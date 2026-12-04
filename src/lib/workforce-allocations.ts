export type Allocation={project_id:string|null;scheduled_minutes:number;actual_minutes:number|null};
export type CurrentDay={id:string;employee_id:string;work_date:string;hourly_rate_cents:number;burden_bps:number;original_actual_minutes:number|null;revision:number;allocations:unknown};
export function validateAllocations(value:unknown):Allocation[]{
 if(!Array.isArray(value)||value.length>20)throw Error("Choose up to 20 project allocations.");
 const seen=new Set<string|null>();let planned=0,actual=0,confirmed=0;
 const result=value.map((v:unknown)=>{
  if(!v||typeof v!=="object"||Array.isArray(v))throw Error("Invalid allocation.");
  const a=v as Record<string,unknown>,p=a["project_id"],s=a["scheduled_minutes"],w=a["actual_minutes"];
  if(Object.keys(a).length!==3||!(p===null||typeof p==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p))||typeof s!=="number"||!Number.isInteger(s)||s<0||s>1440||!(w===null||typeof w==="number"&&Number.isInteger(w)&&w>=0&&w<=1440)||s===0&&(w===null||w===0))throw Error("Invalid project or minutes.");
  const key=p===null?null:p.toLowerCase();
  if(seen.has(key))throw Error("Combine repeated project allocations.");seen.add(key);planned+=s;if(w!==null){confirmed++;actual+=w;}
  return {project_id:key,scheduled_minutes:s,actual_minutes:w};
 });
 if(planned>1440||actual>1440||confirmed!==0&&confirmed!==result.length)throw Error("Confirm all allocations together and keep daily totals within 24 hours.");
 return result;
}
export function currentDaySummary(day:CurrentDay){
 const allocations=validateAllocations(day.allocations);
 return {...day,allocations,scheduled_minutes:allocations.reduce((n,a)=>n+a.scheduled_minutes,0),actual_minutes:allocations.length&&allocations.some(a=>a.actual_minutes===null)?null:allocations.reduce((n,a)=>n+(a.actual_minutes??0),0),cancelled:allocations.length===0};
}
export function costRows(days:readonly CurrentDay[]){
 return days.flatMap(d=>validateAllocations(d.allocations).map(a=>({...a,hourly_rate_cents:d.hourly_rate_cents,burden_bps:d.burden_bps})));
}
