import {buildPayPeriodReport,validatePayPeriod} from "../workforce-pay-period";
import {validateAllocations} from "../workforce-allocations";

type Label={id:string;name:string};
export type WorkforcePeriodSource={
 as_of_date:string;generated_at:string;
 days:{id:string;employee_id:string;work_date:string;hourly_rate_cents:number;burden_bps:number;allocations:unknown}[];
 employees:Label[];projects:Label[];
};
const uuid=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function summarizeWorkforcePeriod(source:WorkforcePeriodSource,start:string,end:string){
 validatePayPeriod(start,end);validatePayPeriod(source.as_of_date,source.as_of_date);
 if(!Array.isArray(source.days)||source.days.length>2000||!Array.isArray(source.employees)||!Array.isArray(source.projects)||!Number.isFinite(Date.parse(source.generated_at)))throw Error("Complete workforce snapshot unavailable.");
 const dayIds=new Set<string>();
 const days=source.days.map(d=>{
  validatePayPeriod(d.work_date,d.work_date);
  if(!uuid.test(d.id)||!uuid.test(d.employee_id)||dayIds.has(d.id)||!Number.isInteger(d.hourly_rate_cents)||d.hourly_rate_cents<0||d.hourly_rate_cents>1000000||!Number.isInteger(d.burden_bps)||d.burden_bps<0||d.burden_bps>10000)throw Error("Invalid workforce snapshot.");
  dayIds.add(d.id);
  return {id:d.id,employee_id:d.employee_id,work_date:d.work_date,hourly_rate_cents:d.hourly_rate_cents,burden_bps:d.burden_bps,allocations:validateAllocations(d.allocations)};
 });
 const result=buildPayPeriodReport(days,start,end,source.as_of_date);
 if(result.employees.length>500||result.projects.length>500)throw Error("Narrow the period to review a complete report.");
 const employees=new Map(source.employees.map(e=>[e.id,e.name]));
 const projects=new Map(source.projects.map(p=>[p.id,p.name]));
 const {exceptions,...totals}=result;
 return {...totals,employees:result.employees.map(e=>({...e,name:employees.get(e.employeeId)??e.employeeId})),
  projects:result.projects.map(p=>({...p,name:p.projectId===null?"Company / overhead":projects.get(p.projectId)??p.projectId})),
  exceptions:exceptions.slice(0,100),exception_count:exceptions.length,exceptions_truncated:exceptions.length>100,
  reviewReady:days.length>0&&result.confirmedDays>0&&result.reviewReady,
  start_date:start,end_date:end,as_of_date:source.as_of_date,generated_at:source.generated_at,day_count:days.length,currency:"USD",money_unit:"cents",time_unit:"minutes",
  status:"provisional_timekeeping",payment_executed:false,period_close_executed:false,
  limitations:["Uses latest effective allocations and saved day rates. Straight-time estimates only; not statutory wages, overtime, deductions, taxes, disbursement or payroll payment evidence.","Recorded days only; missing unscheduled work cannot be detected. ReviewReady describes recorded hours, not authority to close a period. Period closure status is not checked."]};
}
