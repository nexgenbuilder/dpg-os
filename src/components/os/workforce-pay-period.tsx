import {WorkforcePeriodClose} from "./workforce-period-close";
import type {CurrentDay} from "@/lib/workforce-allocations";
import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import type {Tables} from "@/integrations/supabase/types";
import {currentDaySummary} from "@/lib/workforce-allocations";
import {weekDates,shiftWorkDate} from "@/lib/workforce-week";
import {buildPayPeriodReport,validatePayPeriod,payPeriodCsv} from "@/lib/workforce-pay-period";
import {OsCard,OsSectionTitle,OsMetric} from "./os-ui";
import {OsButton,OsInput,OsTable} from "./os-form";
type Props={userId:string;today:string;roster:Tables<"workforce_employees">[];projects:{id:string;name:string;project_code:string}[];onDay:(date:string)=>void};
const money=(c:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(c/100);
const hours=(m:number)=>(m/60).toFixed(2);
function downloadReport(name:string,rows:(string|number)[][]){
 const url=URL.createObjectURL(new Blob([payPeriodCsv(rows)],{type:"text/csv;charset=utf-8"}));
 const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function WorkforcePayPeriod({userId,today,roster,projects,onDay}:Props){
 const [range,setRange]=useState(()=>({start:weekDates(today)[0]!,end:weekDates(today)[6]!}));
 const [start,setStart]=useState(range.start),[end,setEnd]=useState(range.end),[error,setError]=useState("");
 const report=useQuery({queryKey:["workforce-pay-period",userId,range.start,range.end,today],queryFn:async()=>{
  const r=await supabase.rpc("read_workforce_period_snapshot",{_start:range.start,_end:range.end});
  if(r.error||!Array.isArray(r.data))throw Error("Complete period snapshot unavailable.");
  const rows=r.data as unknown as CurrentDay[];
  return {report:buildPayPeriodReport(rows.map(currentDaySummary),range.start,range.end,today),snapshot:r.data,rowCount:rows.length,readAt:new Date().toISOString()};
 }});
 const name=(id:string)=>roster.find(e=>e.id===id)?.full_name??id;
 const projectName=(id:string|null)=>id?projects.find(p=>p.id===id)?.name??id:"Company / overhead";
 function apply(a:string,b:string){try{validatePayPeriod(a,b);setStart(a);setEnd(b);setRange({start:a,end:b});setError("");}catch(e){setError(e instanceof Error?e.message:"Invalid period.");}}
 const data=report.error?undefined:report.data?.report;
 const exportable=!!data&&!report.isFetching&&start===range.start&&end===range.end;
 const context=["PROVISIONAL straight-time estimate (USD); not payroll or payment evidence",range.start,range.end,report.data?.readAt??""];
 function exportEmployees(){if(!data||!exportable)return;downloadReport("employee-wage-estimates-"+range.start+"-"+range.end+".csv",[context,["Employee ID","Employee","Scheduled minutes","Confirmed minutes","Unconfirmed minutes","Confirmed days","Pending days through today","Future days","Canceled days","Estimated straight-time wages USD","Estimated loaded labor USD"],...data.employees.map(e=>[e.employeeId,name(e.employeeId),e.plannedMinutes,e.actualMinutes,e.pendingMinutes,e.confirmedDays,e.pendingDays,e.futureDays,e.cancelledDays,e.wageCents/100,e.loadedCents/100])]);}
 function exportProjects(){if(!data||!exportable)return;downloadReport("project-labor-estimates-"+range.start+"-"+range.end+".csv",[context,["Project ID","Project","Scheduled minutes","Confirmed minutes","Unconfirmed minutes","Planned loaded cost USD","Estimated wages USD","Confirmed loaded cost USD"],...data.projects.map(p=>[p.projectId??"company",projectName(p.projectId),p.plannedMinutes,p.actualMinutes,p.pendingMinutes,p.plannedCents/100,p.wageCents/100,p.loadedCents/100])]);}
 return <OsCard className="space-y-4"><OsSectionTitle>Pay-period command center</OsSectionTitle><p className="text-sm text-muted-foreground">Review current timekeeping across any 1–31 day period. Figures are provisional straight-time estimates, not statutory gross or net pay.</p>
 <div className="grid gap-3 sm:grid-cols-3"><OsInput label="Period start" type="date" value={start} onChange={e=>setStart(e.target.value)}/><OsInput label="Period end" type="date" value={end} onChange={e=>setEnd(e.target.value)}/><div className="self-end"><OsButton disabled={report.isFetching} onClick={()=>apply(start,end)}>Apply period</OsButton></div></div>
 <div className="flex flex-wrap gap-2"><OsButton variant="ghost" onClick={()=>apply(weekDates(today)[0]!,weekDates(today)[6]!)}>This week</OsButton><OsButton variant="ghost" onClick={()=>apply(shiftWorkDate(weekDates(today)[0]!,-7),shiftWorkDate(weekDates(today)[6]!,-7))}>Last week</OsButton><OsButton variant="ghost" onClick={()=>apply(shiftWorkDate(weekDates(today)[0]!,-7),weekDates(today)[6]!)}>Last + current week</OsButton><OsButton variant="ghost" disabled={report.isFetching} onClick={()=>void report.refetch()}>Refresh report</OsButton></div>
 {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
 {report.error?<p role="alert">Unable to load complete period records. No totals or export are available.</p>:!data?<p>Loading period…</p>:<>
 <p className="text-sm font-medium">{range.start} — {range.end} · {report.data?.rowCount} recorded workdays{report.isFetching?" · Refreshing…":""}</p>
 <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><OsMetric label="Scheduled hours" value={hours(data.totals.plannedMinutes)}/><OsMetric label="Confirmed hours" value={hours(data.totals.actualMinutes)}/><OsMetric label="Straight-time wage estimate" value={money(data.totals.wageCents)}/><OsMetric label="Confirmed loaded labor" value={money(data.totals.loadedCents)}/></div>
 <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><OsMetric label="Awaiting confirmation through today" value={String(data.pendingDays)}/><OsMetric label="Future scheduled days" value={String(data.futureDays)}/><OsMetric label="Confirmed zero-hour days" value={String(data.absentDays)}/><OsMetric label="Canceled days" value={String(data.cancelledDays)}/></div>
 <p className="rounded border p-3 text-sm">{!report.data?.rowCount?"No workdays recorded; verify all work has been entered.":data.reviewReady?"Recorded days are confirmed and the period has ended. Review for missing work, adjustments and payroll compliance before payment.":data.pendingDays?"Review outstanding time confirmations before payroll preparation.":"Period remains open or includes future work."}</p>
 <OsSectionTitle>Employee earnings review</OsSectionTitle><OsTable head={["Employee","Scheduled hours","Confirmed hours","Pending days","Future days","Estimated wages","Loaded cost"]}>{data.employees.map(e=><tr key={e.employeeId}><td>{name(e.employeeId)}</td><td>{hours(e.plannedMinutes)}</td><td>{hours(e.actualMinutes)}</td><td>{e.pendingDays}</td><td>{e.futureDays}</td><td>{money(e.wageCents)}</td><td>{money(e.loadedCents)}</td></tr>)}</OsTable>
 <OsSectionTitle>Labor allocation by project</OsSectionTitle><OsTable head={["Project","Planned hours","Confirmed hours","Unconfirmed hours","Planned loaded cost","Confirmed loaded cost"]}>{data.projects.map(p=><tr key={p.projectId??"company"}><td>{projectName(p.projectId)}</td><td>{hours(p.plannedMinutes)}</td><td>{hours(p.actualMinutes)}</td><td>{hours(p.pendingMinutes)}</td><td>{money(p.plannedCents)}</td><td>{money(p.loadedCents)}</td></tr>)}</OsTable>
 <OsSectionTitle>Time confirmation queue</OsSectionTitle><OsTable head={["Employee","Work date","Status","Review"]}>{data.exceptions.filter(e=>e.status==="pending").map(e=><tr key={e.dayId}><td>{name(e.employeeId)}</td><td>{e.date}</td><td>Unconfirmed</td><td><OsButton variant="ghost" onClick={()=>onDay(e.date)}>Open daily hours</OsButton></td></tr>)}</OsTable>{!data.pendingDays&&<p className="text-sm text-muted-foreground">No recorded workdays through today awaiting confirmation in this period.</p>}
 {report.data&&<WorkforcePeriodClose key={range.start+":"+range.end+":"+report.data.readAt} userId={userId} start={range.start} end={range.end} today={today} snapshot={report.data.snapshot} canClose={exportable&&data.reviewReady&&report.data.rowCount>0} estimateCents={data.totals.wageCents} refresh={()=>void report.refetch()}/>}
 <div className="flex flex-wrap gap-2"><OsButton variant="ghost" disabled={!exportable} onClick={exportEmployees}>Export employee estimates CSV</OsButton><OsButton variant="ghost" disabled={!exportable} onClick={exportProjects}>Export project labor CSV</OsButton></div>
 <p className="text-xs text-muted-foreground">Export includes sensitive compensation data. Keep it private. Estimates use saved assignment rates and current revisions; no overtime, deductions, taxes, missing unrecorded work, statutory payment reconciliation or finalized payroll runs. Refresh before using an export. No expense or payroll records are posted.</p>
 </>}
 </OsCard>;
}
