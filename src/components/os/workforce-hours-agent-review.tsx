import {useState} from "react";
import {useMutation} from "@tanstack/react-query";
import {supabase} from "@/lib/release-client";
import {parseHoursReview,hoursReviewTotals,type HoursReview} from "@/lib/agent-core/workforce-hours-review";
import type {Tables} from "@/lib/release-schema";
import type {Json} from "@/integrations/supabase/types";
import {OsCard,OsSectionTitle} from "./os-ui";
import {OsButton} from "./os-form";
type Props={roster:Tables<"workforce_employees">[];projects:{id:string;name:string;project_code:string}[];onSaved:()=>void};
const money=(c:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(c/100);
export function WorkforceHoursAgentReview({roster,projects,onSaved}:Props){
 const [raw,setRaw]=useState(""),[review,setReview]=useState<HoursReview[]|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const totals=review?hoursReviewTotals(review):null;
 const projectName=(id:string|null)=>id===null?"Company / overhead":projects.find(p=>p.id===id)?.name??id;
 const save=useMutation({retry:false,mutationFn:async(plan:HoursReview[])=>{
  const validated=parseHoursReview(plan);
  const r=await supabase.rpc("save_reviewed_workforce_hours",{_plan:validated as unknown as Json});
  if(r.error)throw Error(r.error.message||"Hours review could not be saved.");
  if(r.data!==validated.length)throw Error("Save result could not be verified.");
  return r.data;
 },onSuccess:n=>{setNotice(n+" workday revisions saved.");setRaw("");setReview(null);onSaved();},onError:e=>{setError(e.message+" Refresh and inspect workdays before retrying.");setReview(null);onSaved();}});
 return <OsCard className="space-y-3"><OsSectionTitle>Review agent hours and corrections</OsSectionTitle>
 <p className="text-sm text-muted-foreground">Paste the review_plan array from the agent's hours preview. Verify actual hours against your own records. This appends revisions to existing days; it does not issue payroll.</p>
 <textarea aria-label="Agent hours review plan" className="w-full rounded border bg-background p-3 text-xs" rows={4} value={raw} maxLength={2000000} disabled={save.isPending} onChange={e=>{setRaw(e.target.value);setReview(null);setError("");setNotice("");}}/>
 <OsButton variant="ghost" disabled={save.isPending||!raw.trim()} onClick={()=>{try{setReview(parseHoursReview(JSON.parse(raw)));setError("");setNotice("");}catch(e){setReview(null);setError(e instanceof Error?e.message:"Invalid hours plan.");}}}>Review workdays</OsButton>
 {review&&totals&&<div className="space-y-2 rounded border p-3"><p className="font-medium">{totals.days} workdays · {totals.absences} zero-hour absences</p><p className="text-sm">Confirmed hours in selected days: {(totals.before.actualMinutes/60).toFixed(2)} → {(totals.after.actualMinutes/60).toFixed(2)} · Loaded actual estimate: {money(totals.before.loadedActualCents)} → {money(totals.after.loadedActualCents)}</p>
 <div className="max-h-96 overflow-y-auto space-y-2">{review.map(d=><div className="border rounded p-2 text-sm" key={d.before.id}><p className="font-medium">{roster.find(w=>w.id===d.before.employee_id)?.full_name??d.before.employee_id} · {d.before.work_date} · Revision {d.before.revision}</p><p>Reason: {d.reason}</p><p className="text-muted-foreground">Before:</p>{d.before.allocations.map((a,i)=><p key={i}>{projectName(a.project_id)} · {a.scheduled_minutes} planned / {a.actual_minutes??"pending"} actual min</p>)}<p className="font-medium">Proposed:</p>{d.allocations.map((a,i)=><p key={i}>{projectName(a.project_id)} · {a.scheduled_minutes} planned / {a.actual_minutes} actual min</p>)}</div>)}</div>
 <OsButton disabled={save.isPending} onClick={()=>{if(window.confirm("Save all "+totals.days+" reviewed workday revisions?")){setError("");save.mutate(review);}}}>{save.isPending?"Saving…":"Confirm and save revisions"}</OsButton></div>}
 {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}{notice&&<p role="status" className="text-sm">{notice}</p>}</OsCard>;
}
