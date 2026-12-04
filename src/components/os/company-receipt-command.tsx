import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import {useOsSession} from "@/lib/os-session";
import {useCanWrite} from "@/lib/os-permissions";
import {draftStatus,summarizeDrafts,validReceiptActivityRange,type DraftStatus,type DraftSummary} from "@/lib/receipts/receipt-command-summary";
import {OsCard,OsMetric,OsSectionTitle} from "./os-ui";
import {OsButton,OsInput,OsSelect,OsTable} from "./os-form";
type Activity={employee_id:string;employee_name:string;employee_active:boolean;drafts_created:number;receipts_posted:number;attempts_reserved:number};
type Snapshot={asOf:string;drafts:DraftSummary[];activity:Activity[];missingReceiptReferences:number};
const labels:Record<DraftStatus,string>={missing_original:"Missing retained original",awaiting_extraction:"Awaiting extraction / entry",needs_review:"Review exceptions",awaiting_confirmation:"Awaiting human confirmation"};
const date=(offset=0)=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10);
export function CompanyReceiptCommand(){
 const {data:session,isLoading}=useOsSession(),permission=useCanWrite("finance");
 if(isLoading||permission.isLoading)return <OsCard>Checking receipt oversight access…</OsCard>;
 if(!session?.roles.includes("owner_admin")||permission.data!==true)return <OsCard>Company receipt oversight is restricted to active owner administrators with finance permission.</OsCard>;
 return <ReceiptCommandWorkspace key={session.userId} userId={session.userId}/>;
}
function ReceiptCommandWorkspace({userId}:{userId:string}){
 const [range,setRange]=useState(()=>({start:date(-6),end:date()})),[start,setStart]=useState(range.start),[end,setEnd]=useState(range.end),[filter,setFilter]=useState("all"),[employee,setEmployee]=useState("all"),[notice,setNotice]=useState("");
 const query=useQuery({queryKey:["company-receipt-command",userId,range.start,range.end],retry:false,queryFn:async()=>{
  const r=await supabase.rpc("read_company_receipt_command",{_start:range.start,_end:range.end});
  if(r.error||!r.data)throw Error("Company receipt snapshot unavailable.");
  const data=r.data as unknown as Snapshot;
  if(!Array.isArray(data.drafts)||!Array.isArray(data.activity)||!Number.isSafeInteger(data.missingReceiptReferences))throw Error("Invalid receipt snapshot.");
  return {...data,summary:summarizeDrafts(data.drafts)};
 }});
 const data=query.error?undefined:query.data;
 const employees=[...new Map(data?.drafts.map(d=>[d.employee_id,d.employee_name] as const)??[]).entries()].sort((a,b)=>a[1].localeCompare(b[1]));
 const visible=(data?.drafts??[]).filter(d=>(employee==="all"||employee===d.employee_id)&&(filter==="all"||filter===draftStatus(d)||filter==="attribution"&&!d.attribution_chosen||filter==="inactive"&&!d.employee_active));
 function apply(){if(!validReceiptActivityRange(start,end)){setNotice("Choose 1–31 valid calendar days.");return;}setRange({start,end});setNotice("");}
 return <div className="space-y-4">
 <OsCard className="space-y-3"><OsSectionTitle>Company receipt command center</OsSectionTitle><p className="text-sm text-muted-foreground">Read-only oversight across employee receipt queues. Pending reviews are not expenses. Personal draft documents and line details remain private to their owners.</p>
 <div className="grid gap-3 sm:grid-cols-3"><OsInput label="Activity start (UTC)" type="date" value={start} onChange={e=>setStart(e.target.value)}/><OsInput label="Activity end (UTC)" type="date" value={end} onChange={e=>setEnd(e.target.value)}/><div className="self-end flex flex-wrap gap-2"><OsButton disabled={query.isFetching} onClick={apply}>Apply activity range</OsButton><OsButton variant="ghost" disabled={query.isFetching} onClick={()=>void query.refetch()}>Refresh</OsButton></div></div>
 {notice&&<p role="alert">{notice}</p>}{query.error?<p role="alert">Company receipt oversight unavailable. Verify migration 0050 and owner permissions. No partial totals shown.</p>:!data?<p>Loading receipt snapshot…</p>:<p className="text-xs text-muted-foreground">Snapshot: {new Date(data.asOf).toLocaleString()} · Activity {range.start} – {range.end} UTC. Outstanding queue includes all dates.{query.isFetching?" Refreshing…":""}</p>}</OsCard>
 {data&&<>
 <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><OsMetric label="Outstanding drafts" value={String(data.summary.total)}/><OsMetric label="Missing originals" value={String(data.summary.counts.missing_original)}/><OsMetric label="Awaiting extraction / entry" value={String(data.summary.counts.awaiting_extraction)}/><OsMetric label="Review exceptions" value={String(data.summary.counts.needs_review)}/><OsMetric label="Awaiting human confirmation" value={String(data.summary.counts.awaiting_confirmation)}/></div>
 <div className="grid gap-3 sm:grid-cols-3"><OsMetric label="Project decision outstanding" value={String(data.summary.attributionPending)}/><OsMetric label="Drafts held by inactive employees" value={String(data.summary.inactiveOwners)}/><OsMetric label="Expenses without receipt reference" value={String(data.missingReceiptReferences)} hint="Expense dates in activity range; not proof that evidence is required"/></div>
 <OsCard><OsSectionTitle>Employee review queue</OsSectionTitle><div className="mb-3 grid gap-3 sm:grid-cols-2"><OsSelect label="Employee" value={employee} onChange={e=>setEmployee(e.target.value)}><option value="all">All employees</option>{employees.map(([id,name])=><option key={id} value={id}>{name} · {id.slice(0,8)}</option>)}</OsSelect><OsSelect label="Review status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All outstanding drafts</option>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}<option value="attribution">Project decision outstanding</option><option value="inactive">Inactive employee</option></OsSelect></div>
 <p className="mb-2 text-xs text-muted-foreground">{visible.length} matching drafts · Oldest updated first · Showing up to 100 matching records</p>
 <OsTable head={["Employee","Draft reference","Last updated","Status","Project decision","Reserved attempts"]}>{visible.slice(0,100).map(d=><tr key={d.id}><td>{d.employee_name}{!d.employee_active?" (inactive)":""}</td><td>{d.id.slice(0,8)}</td><td>{new Date(d.updated_at).toLocaleString()}</td><td>{labels[draftStatus(d)]}</td><td>{d.attribution_chosen?"Recorded":"Outstanding"}</td><td>{d.attempts}</td></tr>)}</OsTable>{!visible.length&&<p className="text-sm">No matching outstanding drafts.</p>}<p className="mt-3 text-xs text-muted-foreground">Triage flags check basic receipt completeness and arithmetic, not full posting eligibility or actual review approval. Original presence is storage metadata, not a verified download. Inactive employee records require a separately authorized handoff workflow.</p></OsCard>
 <OsCard><OsSectionTitle>Employee submission activity</OsSectionTitle><OsTable head={["Employee","Drafts created","Receipts posted","Recognition attempts reserved"]}>{data.activity.map(a=><tr key={a.employee_id}><td>{a.employee_name}{!a.employee_active?" (inactive)":""}</td><td>{a.drafts_created}</td><td>{a.receipts_posted}</td><td>{a.attempts_reserved}</td></tr>)}</OsTable>{!data.activity.length&&<p className="text-sm">No receipt activity recorded for this range.</p>}<p className="mt-3 text-xs text-muted-foreground">Counts use recorded creation/posting/reservation times (UTC). Reservations are not successful scans, token usage or billing. Posting an expense with company overhead is an explicit attribution, not an unassigned expense.</p></OsCard>
 </>}
 </div>;
}
