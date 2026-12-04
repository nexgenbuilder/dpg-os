import {useState} from "react";
import {useQuery,useMutation,useQueryClient} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import {useCanWrite} from "@/lib/os-permissions";
import {useOsSession} from "@/lib/os-session";
import {constructionDate} from "@/lib/construction-brief";
import {readCompleteRows} from "@/lib/agent-core/complete-rows";
import {loadFieldReports,saveFieldReport,saveFieldHandoff} from "@/lib/field-report-data";
import {OsCard,OsSectionTitle,labelize} from "./os-ui";
import {OsButton,OsInput,OsSelect,OsTextarea} from "./os-form";
const blankReport=()=>({reportDate:constructionDate(new Date()),workPerformed:"",blockers:"",nextSteps:"",observedProgress:""});
const blankHandoff=()=>({title:"",description:"",assignedTo:"",priority:"MEDIUM",dueAt:""});
export function ProjectFieldReports({projectId,status}:{projectId:string;status:string}){
 const qc=useQueryClient();
 const {data:session}=useOsSession();
 const permission=useCanWrite("work");
 const q=useQuery({queryKey:["os-project",projectId,"field-reports",session?.userId],enabled:!!session?.userId,queryFn:()=>loadFieldReports(supabase,projectId)});
 const staff=useQuery({queryKey:["field-report-active-staff",session?.userId],enabled:!!session?.userId&&permission.data===true,queryFn:()=>readCompleteRows((from,to)=>supabase.from("profiles").select("id,full_name",{count:"exact"}).eq("is_active",true).order("full_name").order("id").range(from,to))});
 const [report,setReport]=useState(blankReport);
 const [reportId,setReportId]=useState<string|null>(null);
 const [selected,setSelected]=useState("");
 const [handoff,setHandoff]=useState(blankHandoff);
 const [taskId,setTaskId]=useState<string|null>(null);
 const [notice,setNotice]=useState("");
 const refresh=()=>{for(const key of ["os-project","os-projects","os-tasks","os-my-work","os-command-center"])void qc.invalidateQueries({queryKey:[key]});};
 const reportSave=useMutation({mutationFn:(id:string)=>saveFieldReport(supabase,projectId,id,report),onSuccess:(id)=>{setReport(blankReport());setReportId(null);setSelected(id);setNotice("Field report saved. You can now assign follow-up work separately.");refresh();}});
 const taskSave=useMutation({mutationFn:(id:string)=>{
   const date=new Date(handoff.dueAt);
   if(!Number.isFinite(date.getTime()))throw Error("Choose a valid deadline.");
   return saveFieldHandoff(supabase,projectId,selected,id,{...handoff,dueAt:date.toISOString()});
 },onSuccess:()=>{setTaskId(null);setHandoff(blankHandoff());setNotice("Handoff task created. The assignee can find it in My Work or Tasks; no notification was sent.");refresh();}});
 const editable=permission.data===true&&status!=="CANCELLED";
 const taskEditable=editable&&status!=="COMPLETE";
 const b=q.data;
 return <div className="mb-5 space-y-4">
  <OsCard>
   <div className="flex flex-wrap items-center justify-between gap-2"><OsSectionTitle>Daily field reports</OsSectionTitle><OsButton variant="ghost" onClick={()=>void q.refetch()}>Refresh</OsButton></div>
   <p className="text-sm text-muted-foreground">Record work performed, blockers and next steps. Observed progress is separate from official project progress.</p>
   {notice&&<p role="status" className="mt-3 text-sm">{notice}</p>}
   {editable&&<form className="mt-4 space-y-3" onSubmit={e=>{e.preventDefault();if(reportSave.isPending)return;const id=reportId??crypto.randomUUID();setReportId(id);setNotice("");reportSave.mutate(id);}}>
    <div className="grid gap-3 sm:grid-cols-2"><OsInput label="Report date (Pacific)" type="date" required max={constructionDate(new Date())} value={report.reportDate} disabled={reportSave.isPending} onChange={e=>setReport({...report,reportDate:e.target.value})}/>
    <OsInput label="Observed progress (%) — optional" type="number" min="0" max="100" step="1" value={report.observedProgress} disabled={reportSave.isPending} onChange={e=>setReport({...report,observedProgress:e.target.value})}/></div>
    <OsTextarea label="Work performed" required maxLength={2000} value={report.workPerformed} disabled={reportSave.isPending} onChange={e=>setReport({...report,workPerformed:e.target.value})}/>
    <OsTextarea label="Blockers / issues" maxLength={2000} value={report.blockers} disabled={reportSave.isPending} onChange={e=>setReport({...report,blockers:e.target.value})}/>
    <OsTextarea label="Next steps" maxLength={2000} value={report.nextSteps} disabled={reportSave.isPending} onChange={e=>setReport({...report,nextSteps:e.target.value})}/>
    {reportSave.error&&<p role="alert" className="text-sm text-destructive">{reportSave.error.message}</p>}
    <OsButton type="submit" disabled={reportSave.isPending||!report.workPerformed.trim()}>{reportSave.isPending?"Saving…":"Save field report"}</OsButton>
   </form>}
   {q.isLoading?<p className="mt-4 text-sm">Loading reports…</p>:q.error?<p role="alert" className="mt-4 text-sm text-destructive">Unable to load field reports. Refresh to retry.</p>:b?<div className="mt-4 space-y-3">
    <p className="text-xs text-muted-foreground">{b.recordedReports} valid reports · {b.invalidRecords} malformed records · {b.project.progress}% official project progress</p>
    {!b.reports.length&&<p className="text-sm text-muted-foreground">No field reports recorded yet.</p>}
    {b.reports.map(r=><article key={r.id} className="space-y-2 rounded-lg border p-3 text-sm">
     <p className="font-medium">{r.reportDate} · {r.recordedAuthor??"Author not recorded"}{r.authorActive===false?" (inactive employee)":""}</p>
     {r.observedProgress!==null&&<p className="text-xs">Observed progress: {r.observedProgress}%</p>}
     <p className="whitespace-pre-wrap break-words"><strong>Work:</strong> {r.workPerformed}</p>
     <p className="whitespace-pre-wrap break-words"><strong>Blockers:</strong> {r.blockers||"Not recorded"}</p>
     <p className="whitespace-pre-wrap break-words"><strong>Next:</strong> {r.nextSteps||"Not recorded"}</p>
     {taskEditable&&<OsButton variant="ghost" disabled={taskSave.isPending} onClick={()=>{setSelected(r.id);setNotice("");}}>Use for handoff</OsButton>}
    </article>)}
    {b.truncated&&<p className="text-xs text-muted-foreground">Showing the latest 20 reports.</p>}
   </div>:null}
  </OsCard>
  <OsCard>
   <OsSectionTitle>Operational handoffs</OsSectionTitle>
   <p className="text-sm text-muted-foreground">Create a project task linked to a saved field report. Assignments are recorded in Tasks, not sent as messages.</p>
   {taskEditable&&<form className="mt-4 space-y-3" onSubmit={e=>{e.preventDefault();if(taskSave.isPending)return;const id=taskId??crypto.randomUUID();setTaskId(id);setNotice("");taskSave.mutate(id);}}>
    <OsSelect label="Source field report" required value={selected} disabled={taskSave.isPending} onChange={e=>setSelected(e.target.value)}>
     <option value="">Select saved report</option>
     {b?.reports.map(r=><option key={r.id} value={r.id}>{r.reportDate} · {(r.workPerformed.slice(0,70))}</option>)}
    </OsSelect>
    <OsInput label="Follow-up task" required maxLength={200} value={handoff.title} disabled={taskSave.isPending} onChange={e=>setHandoff({...handoff,title:e.target.value})}/>
    <OsTextarea label="Instructions / context" maxLength={1500} value={handoff.description} disabled={taskSave.isPending} onChange={e=>setHandoff({...handoff,description:e.target.value})}/>
    <div className="grid gap-3 sm:grid-cols-2">
     <OsSelect label="Assign to" required value={handoff.assignedTo} disabled={taskSave.isPending||staff.isLoading||!!staff.error} onChange={e=>setHandoff({...handoff,assignedTo:e.target.value})}><option value="">Choose active employee</option>{staff.data?.map(s=><option key={s.id} value={s.id}>{s.full_name}</option>)}</OsSelect>
     <OsSelect label="Priority" value={handoff.priority} disabled={taskSave.isPending} onChange={e=>setHandoff({...handoff,priority:e.target.value})}>{["LOW","MEDIUM","HIGH","URGENT"].map(p=><option key={p} value={p}>{labelize(p)}</option>)}</OsSelect>
    </div>
    <OsInput label="Deadline (your device's local time)" type="datetime-local" required value={handoff.dueAt} disabled={taskSave.isPending} onChange={e=>setHandoff({...handoff,dueAt:e.target.value})}/>
    {staff.error&&<p role="alert" className="text-sm text-destructive">Unable to load active staff.</p>}
    {taskSave.error&&<p role="alert" className="text-sm text-destructive">{taskSave.error.message}</p>}
    <OsButton type="submit" disabled={taskSave.isPending||!!staff.error||!b?.reports.some(r=>r.id===selected)||!handoff.title.trim()||!handoff.assignedTo||!handoff.dueAt}>{taskSave.isPending?"Assigning…":"Confirm and assign task"}</OsButton>
   </form>}
   {b&&<div className="mt-4 space-y-2"><p className="text-xs text-muted-foreground">{b.handoffs.open} open handoffs · {b.handoffs.recorded} recorded</p>
    {b.handoffs.attention.map(h=><article key={h.id} className="rounded-lg border p-3 text-sm"><p className="font-medium">{h.title}</p><p>{h.assignedName??"Unassigned / unavailable"} · {labelize(h.status)} · {labelize(h.priority)}</p><p className="text-xs text-muted-foreground">{h.dueAt?new Date(h.dueAt).toLocaleString():"No deadline"} · {h.reportId?"Linked report":"Report link unavailable"}</p></article>)}
    {b.handoffs.truncated&&<p className="text-xs text-muted-foreground">Showing first 20 open tasks.</p>}
   </div>}
  </OsCard>
 </div>;
}
