export function shiftWorkDate(date:string,days:number){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isSafeInteger(days))throw Error("Invalid work date");
 const d=new Date(date+"T12:00:00Z");
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==date)throw Error("Invalid work date");
 d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);
}
export function weekDates(date:string){
 const day=new Date(shiftWorkDate(date,0)+"T12:00:00Z").getUTCDay();
 const start=shiftWorkDate(date,-((day+6)%7));
 return Array.from({length:7},(_,i)=>shiftWorkDate(start,i));
}
export function scheduleConflicts(rows:readonly {employee_id:string;work_date:string}[],employees:readonly string[],dates:readonly string[]){
 const ids=new Set(employees),selected=new Set(dates);
 return rows.filter(r=>ids.has(r.employee_id)&&selected.has(r.work_date));
}
