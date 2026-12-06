import {validateAllocations,type Allocation,type CurrentDay} from "../workforce-allocations.ts";
import {workforceCost} from "../workforce-cost.ts";
import {shiftWorkDate} from "../workforce-week.ts";
const uuid=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const exact=(v:unknown,keys:string[]):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const id=(v:unknown)=>{if(typeof v!=="string"||!uuid.test(v))throw Error("Invalid record ID.");return v.toLowerCase();};
const whole=(v:unknown,min:number,max:number):number=>{if(typeof v!=="number"||!Number.isInteger(v)||v<min||v>max)throw Error("Invalid numeric evidence.");return v;};
export type HoursChange={day_id:string;mode:"scheduled"|"explicit";allocations:Allocation[];reason:string};
export type HoursReview={before:CurrentDay&{allocations:Allocation[]};allocations:Allocation[];reason:string};
export function parseHoursChanges(value:unknown):HoursChange[]{
 if(!Array.isArray(value)||value.length<1||value.length>100)throw Error("Review 1–100 workdays.");
 const seen=new Set<string>();return value.map((v:unknown)=>{
  if(!exact(v,["day_id","mode","allocations","reason"])||(v["mode"]!=="scheduled"&&v["mode"]!=="explicit")||typeof v["reason"]!=="string"||!v["reason"].trim()||v["reason"].trim().length>500)throw Error("Invalid hours change or missing reason.");
  const day_id=id(v["day_id"]);if(seen.has(day_id))throw Error("Duplicate workday.");seen.add(day_id);
  const allocations=validateAllocations(v["allocations"]);
  if(v["mode"]==="scheduled"?allocations.length!==0:!allocations.length||allocations.some(a=>a.actual_minutes===null))throw Error("Supply complete actual allocations, or choose scheduled with an empty list.");
  return {day_id,mode:v["mode"],allocations,reason:v["reason"].trim()};
 });
}
function parseDay(v:unknown):HoursReview["before"]{
 if(!exact(v,["id","employee_id","work_date","hourly_rate_cents","burden_bps","original_actual_minutes","revision","allocations"])||typeof v["work_date"]!=="string")throw Error("Incomplete day evidence.");
 return {id:id(v["id"]),employee_id:id(v["employee_id"]),work_date:shiftWorkDate(v["work_date"],0),hourly_rate_cents:whole(v["hourly_rate_cents"],0,1000000),burden_bps:whole(v["burden_bps"],0,10000),original_actual_minutes:v["original_actual_minutes"]===null?null:whole(v["original_actual_minutes"],0,1440),revision:whole(v["revision"],0,2147483646),allocations:validateAllocations(v["allocations"])};
}
export function parseHoursReview(value:unknown):HoursReview[]{
 if(!Array.isArray(value)||value.length<1||value.length>100)throw Error("Review 1–100 workdays.");
 const seen=new Set<string>();return value.map((v:unknown)=>{
  if(!exact(v,["before","allocations","reason"])||typeof v["reason"]!=="string"||!v["reason"].trim()||v["reason"].trim().length>500)throw Error("Invalid review evidence.");
  const before=parseDay(v["before"]),allocations=validateAllocations(v["allocations"]);
  if(seen.has(before.id)||!before.allocations.length||!allocations.length||allocations.some(a=>a.actual_minutes===null))throw Error("Review distinct, noncancelled days with complete actual allocations.");seen.add(before.id);
  if(JSON.stringify(before.allocations)===JSON.stringify(allocations))throw Error("No change to workday.");
  return {before,allocations,reason:v["reason"].trim()};
 }).sort((a,b)=>a.before.id.localeCompare(b.before.id));
}
export function previewHoursChanges(input:unknown,source:{days:unknown[];closed_day_ids:string[];as_of_date:string;project_ids:string[]}){
 const changes=parseHoursChanges(input),today=shiftWorkDate(source.as_of_date,0);
 if(!Array.isArray(source.days)||source.days.length>100||!Array.isArray(source.closed_day_ids)||!Array.isArray(source.project_ids))throw Error("Incomplete hours snapshot.");
 const days=new Map<string,HoursReview["before"]>(),requested=new Set(changes.map(c=>c.day_id));
 for(const raw of source.days){const d=parseDay(raw);if(days.has(d.id)||!requested.has(d.id))throw Error("Unexpected workday evidence.");days.set(d.id,d);}
 const closed=new Set(source.closed_day_ids.map(id)),projects=new Set(source.project_ids.map(id));
 const blockers:{day_id:string;code:string}[]=[],plan:HoursReview[]=[];
 for(const c of changes){const d=days.get(c.day_id);const block=(code:string)=>blockers.push({day_id:c.day_id,code});
  if(!d){block("day_unavailable");continue;}if(closed.has(d.id)){block("closed_period");continue;}if(d.work_date>today){block("future_day");continue;}if(!d.allocations.length){block("cancelled_day");continue;}
  if(c.mode==="scheduled"&&d.allocations.some(a=>a.actual_minutes!==null)){block("already_confirmed_use_explicit_correction");continue;}
  const allocations=c.mode==="scheduled"?d.allocations.map(a=>({...a,actual_minutes:a.scheduled_minutes})):c.allocations;
  if(allocations.some(a=>a.project_id!==null&&!projects.has(a.project_id))){block("project_unavailable");continue;}
  if(JSON.stringify(d.allocations)===JSON.stringify(allocations)){block("no_change");continue;}
  plan.push({before:d,allocations,reason:c.reason});
 }
 if(blockers.length)return {status:"blocked",blockers,review_plan:null,totals:null,saved:false};
 const review_plan=parseHoursReview(plan);return {status:"preview",blockers,review_plan,totals:hoursReviewTotals(review_plan),saved:false};
}
export function hoursReviewTotals(value:unknown){
 const plan=parseHoursReview(value),rows=(after:boolean)=>plan.flatMap(d=>(after?d.allocations:d.before.allocations).map(a=>({...a,hourly_rate_cents:d.before.hourly_rate_cents,burden_bps:d.before.burden_bps})));
 return {days:plan.length,before:workforceCost(rows(false)),after:workforceCost(rows(true)),absences:plan.filter(d=>d.allocations.every(a=>a.actual_minutes===0)).length};
}
