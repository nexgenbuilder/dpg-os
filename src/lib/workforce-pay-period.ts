export type PeriodAllocation={project_id:string|null;scheduled_minutes:number;actual_minutes:number|null};
export type PeriodDay={id:string;employee_id:string;work_date:string;hourly_rate_cents:number;burden_bps:number;allocations:readonly PeriodAllocation[]};
export function validatePayPeriod(start:string,end:string){
 const date=(s:string)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s))throw Error("Choose valid period dates.");const d=new Date(s+"T00:00:00Z");if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==s)throw Error("Choose valid period dates.");return d.getTime();};
 const days=(date(end)-date(start))/86400000+1;
 if(days<1||days>31)throw Error("Choose a period of 1–31 calendar days.");return days;
}
const zero=()=>({plannedMinutes:0,actualMinutes:0,pendingMinutes:0,wageCents:0,loadedCents:0,plannedCents:0});
type Totals=ReturnType<typeof zero>;
function add(t:Totals,a:PeriodAllocation,rate:number,burden:number){
 t.plannedMinutes+=a.scheduled_minutes;t.plannedCents+=Math.round(a.scheduled_minutes*rate/60*(1+burden/10000));
 if(a.actual_minutes===null)t.pendingMinutes+=a.scheduled_minutes;
 else{t.actualMinutes+=a.actual_minutes;t.wageCents+=Math.round(a.actual_minutes*rate/60);t.loadedCents+=Math.round(a.actual_minutes*rate/60*(1+burden/10000));}
}
export function buildPayPeriodReport(days:readonly PeriodDay[],start:string,end:string,asOf:string){
 validatePayPeriod(start,end);validatePayPeriod(asOf,asOf);
 const totals=zero(),employees=new Map<string,Totals&{confirmedDays:number;pendingDays:number;futureDays:number;cancelledDays:number}>(),projects=new Map<string|null,Totals>();
 const seen=new Set<string>(),exceptions:{dayId:string;employeeId:string;date:string;status:"pending"|"future"}[]=[];
 let confirmedDays=0,pendingDays=0,futureDays=0,cancelledDays=0,absentDays=0;
 for(const d of days){
  const key=d.employee_id+"|"+d.work_date;
  if(d.work_date<start||d.work_date>end||seen.has(key))throw Error("Incomplete or inconsistent workday records; refresh report.");seen.add(key);
  if(!employees.has(d.employee_id))employees.set(d.employee_id,{...zero(),confirmedDays:0,pendingDays:0,futureDays:0,cancelledDays:0});
  const e=employees.get(d.employee_id)!;
  if(!d.allocations.length){cancelledDays++;e.cancelledDays++;continue;}
  const pending=d.allocations.some(a=>a.actual_minutes===null);
  if(pending){const future=d.work_date>asOf;exceptions.push({dayId:d.id,employeeId:d.employee_id,date:d.work_date,status:future?"future":"pending"});if(future){futureDays++;e.futureDays++;}else{pendingDays++;e.pendingDays++;}}
  else{confirmedDays++;e.confirmedDays++;if(d.allocations.every(a=>a.actual_minutes===0))absentDays++;}
  for(const a of d.allocations){if(!projects.has(a.project_id))projects.set(a.project_id,zero());add(totals,a,d.hourly_rate_cents,d.burden_bps);add(e,a,d.hourly_rate_cents,d.burden_bps);add(projects.get(a.project_id)!,a,d.hourly_rate_cents,d.burden_bps);}
 }
 return {totals,employees:[...employees].map(([employeeId,value])=>({employeeId,...value})),projects:[...projects].map(([projectId,value])=>({projectId,...value})),exceptions,confirmedDays,pendingDays,futureDays,cancelledDays,absentDays,periodEnded:end<asOf,reviewReady:end<asOf&&pendingDays===0&&futureDays===0};
}
/** CSV cells are quoted and spreadsheet formula prefixes neutralized. */
export function csvCell(value:string|number){let s=String(value);if(typeof value==="string"&&/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
export function payPeriodCsv(rows:readonly (readonly (string|number)[])[]){return rows.map(r=>r.map(csvCell).join(",")).join("\r\n")+"\r\n";}
