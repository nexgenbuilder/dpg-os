import {useQuery} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import {loadConstructionBrief} from "@/lib/construction-brief-data";
import {OsCard,OsSectionTitle,OsField,labelize} from "./os-ui";
import {OsActionButton} from "./os-actions";
export function ConstructionBriefCard({projectId,onOpen}:{projectId:string;onOpen:(tab:string)=>void}){
 const q=useQuery({queryKey:["os-project",projectId,"construction-brief"],queryFn:()=>loadConstructionBrief(supabase,projectId)});
 const b=q.data;
 return <OsCard className="mb-5">
 <div className="flex items-center justify-between gap-2"><OsSectionTitle>Construction briefing</OsSectionTitle><OsActionButton action="open" onClick={()=>void q.refetch()}>Refresh</OsActionButton></div>
 {q.isLoading?<p className="text-sm text-muted-foreground">Loading field records…</p>:q.error?<p role="alert" className="text-sm text-destructive">Briefing unavailable. Verify project tracking migrations and permissions, then retry.</p>:!b?<p>Project unavailable.</p>:<>
 <p className="mb-3 text-xs text-muted-foreground">Saved record review · {b.localDate} Pacific time</p>
 <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><OsField label="Overdue tasks" value={String(b.tasks.overdue)}/><OsField label="Overdue milestones" value={String(b.milestones.overdue)}/><OsField label="DPG allocation gaps" value={String(b.materials.dpgNeedsAllocation)}/><OsField label="Pending change orders" value={String(b.changes.pending)}/></div>
 <div className="mt-4 flex flex-wrap gap-2">{b.flags.length?b.flags.map(f=><span key={f} className="rounded border px-2 py-1 text-xs">{labelize(f)}</span>):<span className="text-xs text-muted-foreground">No exceptions detected in saved records.</span>}</div>
 {b.milestones.next&&<p className="mt-3 text-sm">Next recorded milestone: {b.milestones.next.name} · {b.milestones.next.due_date??"No due date"}</p>}
 <div className="mt-3 flex flex-wrap gap-2">{["tasks","timeline","materials","changes"].map(t=><OsActionButton key={t} action="open" onClick={()=>onOpen(t)}>{labelize(t)}</OsActionButton>)}</div>
 <p className="mt-3 text-xs text-muted-foreground">Allocation is not delivery. Flags reflect saved records, not a schedule forecast.</p></>}
 </OsCard>;
}
