import {useQuery,useMutation,useQueryClient} from "@tanstack/react-query";
import {Link} from "@tanstack/react-router";
import {supabase} from "@/integrations/supabase/client";
import {useOsSession} from "@/lib/os-session";
import {loadEmployeeCommunicationBrief,markOwnAlertRead} from "@/lib/employee-communication-brief-data";
import {OsCard,OsSectionTitle,OsField,labelize,shortDate} from "./os-ui";
import {OsButton} from "./os-form";
function RecordLink({type,id}:{type:string|null;id:string|null}){
 if(!id)return null;
 if(type==="contact")return <Link className="text-xs text-accent" to="/os/contacts/$id" params={{id}}>Open contact</Link>;
 if(type==="lead")return <Link className="text-xs text-accent" to="/os/leads/$id" params={{id}}>Open lead</Link>;
 if(type==="opportunity")return <Link className="text-xs text-accent" to="/os/opportunities/$id" params={{id}}>Open opportunity</Link>;
 if(type==="project")return <Link className="text-xs text-accent" to="/os/projects/$id" params={{id}}>Open project</Link>;
 return null;
}
export function EmployeeCommunicationBrief(){
 const {data:session}=useOsSession(),qc=useQueryClient();
 const q=useQuery({queryKey:["os-communications","employee-brief",session?.userId],enabled:!!session?.userId,queryFn:()=>loadEmployeeCommunicationBrief(supabase),retry:false});
 const ack=useMutation({mutationFn:(id:string)=>markOwnAlertRead(supabase,id),onSuccess:()=>{for(const key of ["os-communications","os-notifications","os-notifications-page"])void qc.invalidateQueries({queryKey:[key]});}});
 const r=q.data;
 return <OsCard className="mb-5 space-y-4">
 <div className="flex flex-wrap items-center justify-between gap-2"><OsSectionTitle>My communication briefing</OsSectionTitle><OsButton variant="ghost" disabled={q.isFetching||!session?.userId} onClick={()=>void q.refetch()}>Refresh briefing</OsButton></div>
 {!session?.userId?<p className="text-sm text-muted-foreground">Sign in to review your personal briefing.</p>:q.isPending?<p>Loading your saved mentions, alerts and work…</p>:q.error?<p role="alert" className="text-sm text-destructive">{q.error.message}</p>:r?<div className="space-y-4">
 <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><OsField label="Recorded mentions" value={String(r.mentions.total)}/><OsField label="Unread alerts" value={String(r.notifications.unread)}/><OsField label="Open assigned tasks" value={String(r.work.open)}/><OsField label="Overdue assigned tasks" value={String(r.work.overdue)}/></div>
 <div className="grid gap-4 xl:grid-cols-3">
 <section className="space-y-2"><h3 className="font-medium text-sm">Tagged communications</h3>
 {r.mentions.unavailable>0&&<p className="text-xs text-muted-foreground">{r.mentions.unavailable} linked communications unavailable.</p>}
 <div className="max-h-[420px] overflow-y-auto space-y-2">{r.mentions.items.map(m=><details key={m.mentionId} className="rounded-lg border p-3 text-sm"><summary className="cursor-pointer break-words">{m.subject??labelize(m.kind)}</summary><p className="mt-2 text-xs text-muted-foreground">Tagged by {m.taggedBy??"Unknown teammate"} · {shortDate(m.taggedAt)} · {labelize(m.status)}</p><p className="mt-2 whitespace-pre-wrap break-words">{m.excerpt??"No body recorded"}</p>{m.excerptTruncated&&<p className="text-xs">Excerpt only.</p>}<p className="text-xs text-muted-foreground">{m.relatedLabel??"No linked record"}</p><RecordLink type={m.relatedType} id={m.relatedId}/></details>)}</div>
 {!r.mentions.count&&<p className="text-sm text-muted-foreground">No visible tagged communications.</p>}{r.mentions.truncated&&<p className="text-xs">Showing 25 of {r.mentions.count} visible mentions.</p>}
 </section>
 <section className="space-y-2"><h3 className="font-medium text-sm">Unread notifications ({r.notifications.unreadMentionAlerts} mention alerts)</h3>
 <div className="max-h-[420px] overflow-y-auto space-y-2">{r.notifications.attention.items.map(n=><article key={n.id} className="rounded-lg border p-3 text-sm"><p className="font-medium break-words">{n.title}</p><p className="text-xs text-muted-foreground">{labelize(n.eventType)} · {shortDate(n.createdAt)}</p><p className="whitespace-pre-wrap break-words">{n.body}</p><OsButton variant="ghost" disabled={ack.isPending} onClick={()=>ack.mutate(n.id)}>Mark alert read</OsButton></article>)}</div>
 {ack.error&&<p role="alert" className="text-sm text-destructive">{ack.error.message}</p>}
 {!r.notifications.unread&&<p className="text-sm text-muted-foreground">No unread alerts.</p>}{r.notifications.attention.truncated&&<p className="text-xs">Showing 25 of {r.notifications.unread} unread alerts.</p>}
 </section>
 <section className="space-y-2"><h3 className="font-medium text-sm">Assigned work ({r.work.followUps} follow-ups)</h3><p className="text-xs text-muted-foreground">{r.work.unscheduled} unscheduled · {r.work.invalidDate} invalid dates</p>
 <div className="max-h-[420px] overflow-y-auto space-y-2">{r.work.attention.items.map(t=><article key={t.id} className="rounded-lg border p-3 text-sm"><p className="font-medium break-words">{t.title}</p><p className="text-xs text-muted-foreground">{labelize(t.priority)} · {labelize(t.dueState)} · {labelize(t.status)}</p><p className="text-xs">{t.due_at?new Date(t.due_at).toLocaleString():"No deadline"}</p><p className="whitespace-pre-wrap break-words">{t.description}</p><RecordLink type={t.related_type} id={t.related_id}/></article>)}</div>
 {!r.work.open&&<p className="text-sm text-muted-foreground">No open assigned tasks.</p>}{r.work.attention.truncated&&<p className="text-xs">Showing 30 of {r.work.open} tasks.</p>}<Link to="/os/tasks" className="text-xs text-accent">Manage tasks</Link>
 </section>
 </div><p className="text-xs text-muted-foreground">Marking an alert read does not acknowledge a communication or complete any assigned work. Mentions and tasks are separate records.</p>
 </div>:null}
 </OsCard>;
}
