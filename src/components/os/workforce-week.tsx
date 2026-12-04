import {currentDaySummary,costRows} from "@/lib/workforce-allocations";
import {useState} from "react";
import {useQuery,useMutation,useQueryClient} from "@tanstack/react-query";
import type {Tables} from "@/integrations/supabase/types";
import {supabase} from "@/integrations/supabase/client";
import {readCompleteRows} from "@/lib/agent-core/complete-rows";
import {weekDates,shiftWorkDate,scheduleConflicts} from "@/lib/workforce-week";
import {workforceCost,hoursToMinutes} from "@/lib/workforce-cost";
import {OsCard,OsSectionTitle,OsMetric} from "./os-ui";
import {OsButton,OsInput,OsSelect} from "./os-form";
type Props={userId:string;anchor:string;roster:Tables<"workforce_employees">[];projects:{id:string;name:string;project_code:string}[];onDay:(date:string)=>void};
const money=(c:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(c/100);
const h=(m:number)=>(m/60).toFixed(2);
const toggle=(ids:string[],id:string)=>ids.includes(id)?ids.filter(x=>x!==id):[...ids,id];
const weekdays=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
export function WorkforceWeek({userId,anchor,roster,projects,onDay}:Props){
 const qc=useQueryClient();
 const [week,setWeek]=useState(()=>weekDates(anchor)[0]!);
 const [employees,setEmployees]=useState<string[]>([]),[selectedDates,setSelectedDates]=useState<string[]>([]);
 const [project,setProject]=useState("company"),[duration,setDuration]=useState("8"),[notice,setNotice]=useState("");
 const dates=weekDates(week);
 const query=useQuery({queryKey:["workforce-week",userId,dates[0]],queryFn:()=>readCompleteRows((from,to)=>supabase.from("workforce_current_days").select("*",{count:"exact"}).gte("work_date",dates[0]!).lte("work_date",dates[6]!).order("work_date").order("id").range(from,to))});
 const rows=(query.data??[]).map(currentDaySummary),conflicts=scheduleConflicts(rows,employees,selectedDates);
 const active=roster.filter(e=>e.is_active);
 const visible=roster.filter(e=>e.is_active||rows.some(r=>r.employee_id===e.id));
 const byCell=new Map(rows.map(r=>[r.employee_id+"|"+r.work_date,r]));
 const projectNames=new Map(projects.map(p=>[p.id,p.name]));
 const summary=query.data?workforceCost(costRows(rows)):null;
 const batch=useMutation({mutationFn:async()=>{
  if(!query.data||query.isFetching||!employees.length||!selectedDates.length||employees.some(id=>!active.some(e=>e.id===id))||selectedDates.some(d=>!dates.includes(d))||conflicts.length||project!=="company"&&!projects.some(p=>p.id===project))throw Error("Review the selected employees, dates and existing assignments.");
  const expected=employees.length*selectedDates.length;
  const r=await supabase.rpc("schedule_workforce_week",{_employees:employees,_dates:selectedDates,_project_id:project==="company"?null:project,_minutes:hoursToMinutes(duration)});
  if(r.error)throw r.error;if(r.data!==expected)throw Error("Schedule result could not be confirmed. Refresh before retrying.");
  return expected;
 },onSuccess:n=>{setNotice(n+" daily assignments saved.");setEmployees([]);setSelectedDates([]);for(const k of ["workforce-week","workforce-days","workforce-project-cost","workforce-pay-period"])void qc.invalidateQueries({queryKey:[k]});}});
 const busy=batch.isPending;
 function navigate(days:number){setWeek(w=>shiftWorkDate(w,days));setSelectedDates([]);setNotice("");batch.reset();}
 return <OsCard className="space-y-4">
 <div className="flex flex-wrap items-center justify-between gap-2"><div><OsSectionTitle>Weekly crew planner</OsSectionTitle><p className="text-xs text-muted-foreground">{dates[0]} — {dates[6]} · Pacific work dates</p></div><div className="flex gap-2"><OsButton variant="ghost" disabled={busy} onClick={()=>navigate(-7)}>Previous week</OsButton><OsButton variant="ghost" disabled={busy} onClick={()=>{setWeek(weekDates(anchor)[0]!);setSelectedDates([]);setNotice("");batch.reset();}}>Selected day’s week</OsButton><OsButton variant="ghost" disabled={busy} onClick={()=>navigate(7)}>Next week</OsButton></div></div>
 {query.error?<p role="alert">Weekly schedule unavailable. Retry before scheduling.</p>:query.isLoading?<p>Loading crew schedule…</p>:<>
 {summary&&<div className="grid gap-3 sm:grid-cols-3"><OsMetric label="Weekly planned hours" value={h(summary.scheduledMinutes)}/><OsMetric label="Confirmed hours" value={h(summary.actualMinutes)}/><OsMetric label="Estimated loaded planned cost" value={money(summary.scheduledCents)}/></div>}
 <div className="overflow-x-auto"><table className="w-full min-w-[950px] text-left text-xs"><thead><tr><th className="p-2"><label className="flex gap-2"><input type="checkbox" disabled={busy||!active.length} checked={active.length>0&&active.slice(0,100).every(e=>employees.includes(e.id))} onChange={e=>setEmployees(e.target.checked?active.slice(0,100).map(x=>x.id):[])}/>Employee</label></th>{dates.map((d,i)=><th key={d} className="p-2"><label className="flex gap-1"><input type="checkbox" disabled={busy} checked={selectedDates.includes(d)} onChange={()=>setSelectedDates(s=>toggle(s,d))}/>{weekdays[i]} {d.slice(5)}</label><button type="button" className="mt-1 text-accent underline" onClick={()=>onDay(d)} disabled={busy}>Open day</button></th>)}</tr></thead><tbody>
 {visible.map(e=><tr key={e.id} className="border-t"><td className="p-2"><label className="flex items-center gap-2"><input type="checkbox" disabled={busy||!e.is_active||(!employees.includes(e.id)&&employees.length>=100)} checked={employees.includes(e.id)} onChange={()=>setEmployees(s=>toggle(s,e.id))}/>{e.full_name}{!e.is_active?" (inactive)":""}</label></td>{dates.map(d=>{const r=byCell.get(e.id+"|"+d);return <td key={d} className="p-1"><div className={"min-h-16 rounded border p-2 "+(r?(r.actual_minutes===null?"bg-accent/5":"bg-muted"):employees.includes(e.id)&&selectedDates.includes(d)?"border-accent bg-accent/10":"border-dashed")}>{r?<><p className="font-medium">{r.cancelled?"Canceled":r.allocations.map(a=>a.project_id?projectNames.get(a.project_id)??"Project":"Company").join(" / ")}</p><p>{h(r.scheduled_minutes)}h planned</p><p className="text-muted-foreground">{r.cancelled?"Reopen via daily editor":r.actual_minutes===null?"Pending":h(r.actual_minutes)+"h confirmed"}</p></>:employees.includes(e.id)&&selectedDates.includes(d)?"New assignment":"—"}</div></td>;})}</tr>)}
 </tbody></table>{!visible.length&&<p className="p-3 text-sm">Add employees to begin scheduling.</p>}</div>
 <div className="flex flex-wrap gap-2"><OsButton variant="ghost" disabled={busy} onClick={()=>setSelectedDates(dates.slice(0,5))}>Select weekdays</OsButton><OsButton variant="ghost" disabled={busy} onClick={()=>setSelectedDates(dates)}>Select full week</OsButton><OsButton variant="ghost" disabled={busy} onClick={()=>{setEmployees([]);setSelectedDates([]);}}>Clear selection</OsButton></div>
 <div className="grid gap-3 sm:grid-cols-2"><OsSelect label="Project for selected assignments" value={project} disabled={busy} onChange={e=>setProject(e.target.value)}><option value="company">Company / overhead</option>{projects.map(p=><option key={p.id} value={p.id}>{p.project_code} · {p.name}</option>)}</OsSelect><OsInput label="Hours per selected day" value={duration} disabled={busy} onChange={e=>setDuration(e.target.value)}/></div>
 {conflicts.length>0&&<p role="alert" className="text-sm text-destructive">{conflicts.length} selected employee/date combinations are already assigned. Change your selection; existing records will not be overwritten.</p>}
 <OsButton disabled={busy||query.isFetching||!query.data||!employees.length||!selectedDates.length||conflicts.length>0||employees.some(id=>!active.some(e=>e.id===id))} onClick={()=>{if(window.confirm("Create "+employees.length*selectedDates.length+" daily assignments?"))batch.mutate();}}>Schedule {employees.length*selectedDates.length} assignments</OsButton>
 </>}
 {notice&&<p role="status">{notice}</p>}{batch.error&&<p role="alert" className="text-sm text-destructive">{batch.error.message}</p>}
 <p className="text-xs text-muted-foreground">Select up to 100 active employees and seven dates. A conflict blocks the whole batch. Use Open day to confirm actual hours. This view does not calculate overtime or issue payroll.</p>
 </OsCard>;
}
