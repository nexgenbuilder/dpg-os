import {workforceCost} from "../workforce-cost.ts";
import {shiftWorkDate} from "../workforce-week.ts";

export type ScheduleSelection={employee_ids:string[];dates:string[];project_id:string|null;minutes:number};
type Worker={id:string;name:string;is_active:boolean;hourly_rate_cents:number;burden_bps:number};
type ExistingDay={id:string;employee_id:string;work_date:string;revision:number;state:"pending"|"confirmed"|"cancelled"};
export type ScheduleSource={as_of_date:string;generated_at:string;employees:Worker[];project:{id:string;name:string}|null;existing_days:ExistingDay[];closed_dates:string[]};
const uuid=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function normalizeScheduleSelection(input:ScheduleSelection):ScheduleSelection{
 if(!Array.isArray(input.employee_ids)||input.employee_ids.length<1||input.employee_ids.length>100||!input.employee_ids.every(id=>typeof id==="string"&&uuid.test(id))||
 !Array.isArray(input.dates)||input.dates.length<1||input.dates.length>7||!Number.isInteger(input.minutes)||input.minutes<1||input.minutes>1440||
 !(input.project_id===null||typeof input.project_id==="string"&&uuid.test(input.project_id)))throw Error("Invalid schedule selection.");
 const employee_ids=input.employee_ids.map(id=>id.toLowerCase()).sort(),dates=input.dates.map(d=>shiftWorkDate(d,0)).sort();
 if(new Set(employee_ids).size!==employee_ids.length||new Set(dates).size!==dates.length||dates.at(-1)!>shiftWorkDate(dates[0]!,6))throw Error("Choose unique employees and dates within seven consecutive days.");
 return {employee_ids,dates,project_id:input.project_id?.toLowerCase()??null,minutes:input.minutes};
}
export function previewWorkforceSchedule(raw:ScheduleSelection,source:ScheduleSource){
 const selection=normalizeScheduleSelection(raw),today=shiftWorkDate(source.as_of_date,0);
 if(!Number.isFinite(Date.parse(source.generated_at))||!Array.isArray(source.employees)||!Array.isArray(source.existing_days)||!Array.isArray(source.closed_dates)||source.employees.length>100||source.existing_days.length>700||source.closed_dates.length>7)throw Error("Complete scheduling snapshot unavailable.");
 const workers=new Map<string,Worker>(),employeeIds=new Set(selection.employee_ids),dates=new Set(selection.dates),seen=new Set<string>();
 const blockers:{code:string;employee_id?:string;date?:string;day_id?:string;state?:ExistingDay["state"]}[]=[];
 for(const e of source.employees){
  if(!employeeIds.has(e.id)||workers.has(e.id)||typeof e.name!=="string"||typeof e.is_active!=="boolean"||!Number.isInteger(e.hourly_rate_cents)||e.hourly_rate_cents<0||e.hourly_rate_cents>1000000||!Number.isInteger(e.burden_bps)||e.burden_bps<0||e.burden_bps>10000)throw Error("Invalid roster snapshot.");
  workers.set(e.id,e);
 }
 for(const id of selection.employee_ids){const e=workers.get(id);if(!e||!e.is_active)blockers.push({code:e?"inactive_employee":"employee_unavailable",employee_id:id});}
 if(selection.project_id===null?source.project!==null:source.project!==null&&source.project.id!==selection.project_id)throw Error("Inconsistent project snapshot.");
 if(selection.project_id!==null&&source.project===null)blockers.push({code:"project_unavailable"});
 for(const d of selection.dates)if(d<today)blockers.push({code:"past_date_requires_manual_review",date:d});
 for(const d of source.closed_dates){if(!dates.has(d)||seen.has(d))throw Error("Invalid closed-period snapshot.");seen.add(d);blockers.push({code:"closed_period",date:d});}
 seen.clear();
 for(const day of source.existing_days){
  const cell=day.employee_id+"|"+day.work_date;
  if(!uuid.test(day.id)||!employeeIds.has(day.employee_id)||!dates.has(day.work_date)||seen.has(cell)||!Number.isInteger(day.revision)||day.revision<0||!["pending","confirmed","cancelled"].includes(day.state))throw Error("Invalid existing-day snapshot.");
  seen.add(cell);blockers.push({code:"existing_day",employee_id:day.employee_id,date:day.work_date,day_id:day.id,state:day.state});
 }
 const eligible=blockers.length===0;
 const rows=eligible?selection.employee_ids.flatMap(id=>selection.dates.map(()=>({scheduled_minutes:selection.minutes,actual_minutes:null,hourly_rate_cents:workers.get(id)!.hourly_rate_cents,burden_bps:workers.get(id)!.burden_bps}))):[];
 const totals=eligible?workforceCost(rows):null;
 const employees=eligible?selection.employee_ids.map(id=>{const e=workers.get(id)!;const perDay=workforceCost([{scheduled_minutes:selection.minutes,actual_minutes:null,hourly_rate_cents:e.hourly_rate_cents,burden_bps:e.burden_bps}]);return {employee_id:id,name:e.name,assignment_count:selection.dates.length,scheduled_minutes:selection.minutes*selection.dates.length,planned_loaded_cost_cents:perDay.scheduledCents*selection.dates.length};}):[];
 const review_plan=eligible?{selection,rates:selection.employee_ids.map(id=>{const w=workers.get(id)!;return {employee_id:id,hourly_rate_cents:w.hourly_rate_cents,burden_bps:w.burden_bps};}),project_name:source.project?.name??null}:null;
 return {review_plan,status:eligible?"preview":"blocked",selection,requested_assignments:selection.employee_ids.length*selection.dates.length,blockers,employees,project_name:selection.project_id===null?"Company / overhead":source.project?.name??null,totals:totals?{scheduled_minutes:totals.scheduledMinutes,planned_loaded_cost_cents:totals.scheduledCents}:null,currency:"USD",as_of_date:today,date_basis:"America/Los_Angeles",generated_at:source.generated_at,saved:false,approved:false,note:"Read-only, all-or-nothing schedule preview using current roster rates. Existing cancelled days must be reopened through the revision workflow. No shifts or payroll are created; recheck roster, project, dates, rates and conflicts before any future authorized save."};
}
