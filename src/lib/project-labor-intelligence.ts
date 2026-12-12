import {workforceCost,type WorkforceCostRow} from "./workforce-cost.ts";
export type ProjectLaborRow=WorkforceCostRow&{id:string;project_id:string|null};
export function projectLaborIntelligence(projectId:string,rows:readonly ProjectLaborRow[],originalLaborDollars:number|null){
 const seen=new Set<string>();
 const bounded=(n:number,min:number,max:number)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 if(originalLaborDollars!==null&&(!Number.isFinite(originalLaborDollars)||originalLaborDollars<0||!Number.isSafeInteger(Math.round(originalLaborDollars*100))))throw Error("Invalid original labor budget.");
 for(const r of rows){
  if(!r.id||seen.has(r.id)||r.project_id!==projectId||!bounded(r.scheduled_minutes,0,1440)||!(r.actual_minutes===null||bounded(r.actual_minutes,0,1440))||!bounded(r.hourly_rate_cents,0,1000000)||!bounded(r.burden_bps,0,10000)||r.scheduled_minutes===0&&(r.actual_minutes===null||r.actual_minutes===0))throw Error("Incomplete or inconsistent project labor records.");
  seen.add(r.id);
 }
 const totals=workforceCost(rows),pending=workforceCost(rows.filter(r=>r.actual_minutes===null));
 const tracked=totals.loadedActualCents+pending.scheduledCents;
 if(!Number.isSafeInteger(tracked)||!Number.isSafeInteger(totals.scheduledCents))throw Error("Labor totals exceed supported precision.");
 const budget=originalLaborDollars===null?null:Math.round(originalLaborDollars*100);
 return {original_labor_budget_cents:budget,allocation_count:rows.length,scheduled_minutes:totals.scheduledMinutes,confirmed_minutes:totals.actualMinutes,pending_minutes:totals.pendingMinutes,all_scheduled_loaded_cents:totals.scheduledCents,confirmed_wage_cents:totals.actualCents,confirmed_loaded_cents:totals.loadedActualCents,pending_loaded_cents:pending.scheduledCents,tracked_commitment_cents:tracked,remaining_after_confirmed_cents:budget===null?null:budget-totals.loadedActualCents,remaining_after_tracked_cents:budget===null?null:budget-tracked,baseline_status:budget===null?"budget_unavailable":totals.loadedActualCents>budget?"confirmed_above_baseline":tracked>budget?"tracked_above_baseline":"within_original_baseline",currency:"USD",basis:"Original accepted LABOR category only; confirmed plus pending tracked work, not a full cost-to-complete forecast. Excludes change orders, unentered work, subcontract costs, overtime, scope/project factor adjustments and posted expenses. Not payroll or payment evidence."};
}
