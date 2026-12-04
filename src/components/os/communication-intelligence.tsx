import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Link} from "@tanstack/react-router";
import {supabase} from "@/integrations/supabase/client";
import {useOsSession} from "@/lib/os-session";
import {loadCommunicationHistory,loadFollowUpReview} from "@/lib/communication-intelligence-data";
import {RECORD_TYPES,type RecordType} from "@/lib/communication-intelligence";
import {OsCard,OsSectionTitle,OsField,labelize} from "./os-ui";
import {OsButton,OsSelect} from "./os-form";
type Choice={key:string;type:string;id:string;label:string};
export function CommunicationIntelligence({relations,choicesUnavailable=false,onPrepare}:{relations:Choice[];choicesUnavailable?:boolean;onPrepare:(key:string)=>void}){
 const {data:session}=useOsSession();
 const [key,setKey]=useState("");
 const selected=relations.find(r=>r.key===key);
 const valid=selected&&RECORD_TYPES.includes(selected.type as RecordType);
 const history=useQuery({queryKey:["os-communications","history",session?.userId,key],enabled:!!session?.userId&&!!valid&&!choicesUnavailable,queryFn:()=>loadCommunicationHistory(supabase,selected!.type as RecordType,selected!.id),retry:false});
 const followups=useQuery({queryKey:["os-communications","follow-ups",session?.userId],enabled:!!session?.userId,queryFn:()=>loadFollowUpReview(supabase),retry:false});
 const r=history.data,f=followups.data;
 return <div className="mb-5 grid gap-4 xl:grid-cols-2">
 <OsCard className="space-y-3">
 <div className="flex flex-wrap items-center justify-between gap-2"><OsSectionTitle>Linked communication history</OsSectionTitle><OsButton variant="ghost" disabled={!valid||history.isFetching||choicesUnavailable} onClick={()=>void history.refetch()}>Refresh</OsButton></div>
 <p className="text-sm text-muted-foreground">Select a customer or job. Contact histories include explicitly linked leads, opportunities and projects; a job review stays on that job.</p>
 <OsSelect label="Customer or record" value={key} disabled={choicesUnavailable} onChange={e=>setKey(e.target.value)}><option value="">Choose a saved record</option>{relations.map(v=><option key={v.key} value={v.key}>{labelize(v.type)} · {v.label}</option>)}</OsSelect>
 {choicesUnavailable?<p role="alert" className="text-sm text-muted-foreground">Record choices are unavailable. Retry the communications list.</p>:!valid?<p className="text-sm text-muted-foreground">Choose a record to review its saved history.</p>:history.isPending?<p>Loading linked history…</p>:history.error?<p role="alert" className="text-sm text-destructive">{history.error.message}</p>:r?<div className="space-y-3">
 <div className="grid grid-cols-2 gap-3"><OsField label="Communications" value={String(r.communications)}/><OsField label="Activity notes" value={String(r.activityNotes)}/><OsField label="Unsent logged drafts" value={String(r.drafts)}/><OsField label="Logged inbound / outbound" value={r.loggedInbound+" / "+r.loggedOutbound}/></div>
 {r.conflictingContactLinks>0&&<p className="text-sm text-accent">{r.conflictingContactLinks} conflicting contact links excluded. Review the original records.</p>}
 <OsButton onClick={()=>onPrepare(key)}>Prepare email for selected record</OsButton>
 <div className="max-h-[560px] space-y-2 overflow-y-auto">{r.history.items.map(v=><details key={v.source+":"+v.id} className="rounded-lg border p-3 text-sm">
 <summary className="cursor-pointer font-medium break-words">{v.subject??labelize(v.kind)} · {labelize(v.status)}</summary>
 <p className="mt-2 text-xs text-muted-foreground">{new Date(v.occurredAt).toLocaleString()} · {v.recordedBy??"Author not recorded"} · {v.source==="activity"?"Activity note":v.direction??"Direction not recorded"}</p>
 <p className="mt-2 whitespace-pre-wrap break-words">{v.body??"No body recorded"}</p>
 {v.bodyTruncated&&<p className="text-xs text-muted-foreground">Body excerpt; open original record for complete text.</p>}
 <p className="mt-2 text-xs text-muted-foreground">{v.relatedType??"Direct contact"} · {v.source==="activity"?"Recorded note, not a delivery record":v.status==="DRAFT_LOGGED"?"Unsent draft":"Recorded communication, not proof of delivery"}</p>
 </details>)}</div>
 {r.history.count===0&&<p className="text-sm text-muted-foreground">No saved communications or matching activity notes.</p>}
 {r.history.truncated&&<p className="text-xs text-muted-foreground">Showing 40 of {r.history.count} entries.</p>}
 <p className="text-xs text-muted-foreground">Saved history only; no connected mailbox.</p>
 </div>:null}
 </OsCard>
 <OsCard className="space-y-3">
 <div className="flex items-center justify-between gap-2"><OsSectionTitle>Follow-up attention</OsSectionTitle><OsButton variant="ghost" disabled={followups.isFetching} onClick={()=>void followups.refetch()}>Refresh</OsButton></div>
 {followups.isPending?<p>Reviewing recorded follow-ups…</p>:followups.error?<p role="alert" className="text-sm text-destructive">{followups.error.message}</p>:f?<div className="space-y-3">
 <div className="grid grid-cols-2 gap-3">{(["leads","opportunities","tasks"] as const).map(k=><div key={k} className="rounded border p-3"><p className="font-medium text-sm">{labelize(k)}</p><p className="text-xs">{f[k].overdue} overdue · {f[k].unscheduled} unscheduled</p>{f[k].invalidDate>0&&<p className="text-xs">{f[k].invalidDate} invalid dates</p>}</div>)}</div>
 <div className="max-h-[560px] space-y-2 overflow-y-auto">{f.attention.items.map(v=><article key={v.type+":"+v.id} className="rounded-lg border p-3 text-sm">
 <p className="font-medium break-words">{v.label}</p><p className="text-xs text-muted-foreground">{labelize(v.type)} · {labelize(v.state)}{v.due?" · "+v.due:""}</p>
 {v.action&&<p className="mt-1 break-words">{v.action}</p>}
 <div className="mt-2 text-xs text-accent">{v.type==="lead"?<Link to="/os/leads/$id" params={{id:v.id}}>Open lead</Link>:v.type==="opportunity"?<Link to="/os/opportunities/$id" params={{id:v.id}}>Open opportunity</Link>:<Link to="/os/tasks">Open tasks</Link>}</div>
 </article>)}</div>
 {f.attention.count===0&&<p className="text-sm text-muted-foreground">No recorded follow-up exceptions.</p>}
 {f.attention.truncated&&<p className="text-xs text-muted-foreground">Showing 50 of {f.attention.count} attention records.</p>}
 <p className="text-xs text-muted-foreground">Unscheduled is not overdue. Lead, opportunity and task records may represent the same obligation; they are separate counts. These are not inferred missed replies.</p>
 </div>:null}
 </OsCard></div>;
}
