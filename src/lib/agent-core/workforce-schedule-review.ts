import {normalizeScheduleSelection,type ScheduleSelection} from "./workforce-schedule-preview.ts";
import {workforceCost} from "../workforce-cost.ts";
export type ReviewedRate={employee_id:string;hourly_rate_cents:number;burden_bps:number};
export type ScheduleReview={selection:ScheduleSelection;rates:ReviewedRate[];project_name:string|null};
const exact=(value:unknown,keys:string[]):value is Record<string,unknown>=>!!value&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
export function parseScheduleReview(value:unknown):ScheduleReview{
 if(!exact(value,["selection","rates","project_name"])||!exact(value["selection"],["employee_ids","dates","project_id","minutes"])||!Array.isArray(value["rates"]))throw Error("Paste a complete schedule review plan.");
 const selection=normalizeScheduleSelection(value["selection"] as unknown as ScheduleSelection);
 const project_name=value["project_name"];
 if(selection.project_id===null?project_name!==null:typeof project_name!=="string"||!project_name.trim()||project_name.length>500)throw Error("Invalid project label.");
 if(value["rates"].length!==selection.employee_ids.length)throw Error("Review rates for every selected employee.");
 const rates=value["rates"].map((r:unknown)=>{
  if(!exact(r,["employee_id","hourly_rate_cents","burden_bps"])||typeof r["employee_id"]!=="string"||typeof r["hourly_rate_cents"]!=="number"||!Number.isInteger(r["hourly_rate_cents"])||r["hourly_rate_cents"]<0||r["hourly_rate_cents"]>1000000||typeof r["burden_bps"]!=="number"||!Number.isInteger(r["burden_bps"])||r["burden_bps"]<0||r["burden_bps"]>10000)throw Error("Invalid reviewed rate.");
  return {employee_id:r["employee_id"].toLowerCase(),hourly_rate_cents:r["hourly_rate_cents"],burden_bps:r["burden_bps"]};
 }).sort((a,b)=>a.employee_id.localeCompare(b.employee_id));
 if(rates.some((r,i)=>r.employee_id!==selection.employee_ids[i]))throw Error("Reviewed rates do not match the selected roster.");
 return {selection,rates,project_name:project_name as string|null};
}
export function reviewScheduleCost(plan:ScheduleReview){
 const {selection,rates}=parseScheduleReview(plan);
 const rows=rates.flatMap(r=>selection.dates.map(()=>({...r,scheduled_minutes:selection.minutes,actual_minutes:null})));
 const costs=workforceCost(rows);
 return {assignment_count:rows.length,scheduled_minutes:costs.scheduledMinutes,planned_loaded_cost_cents:costs.scheduledCents};
}
