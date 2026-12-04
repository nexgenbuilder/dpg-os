import {calcProjectBudget,round2,type ProjectBudgetRow,type ChangeOrderImpact} from "./estimating/calc";
import {constructionDate,type FieldTask,type FieldMilestone} from "./construction-brief";

export function isCalendarDate(value:string){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const ms=Date.parse(value+"T00:00:00Z");
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===value;
}
const dayDifference=(a:string,b:string)=>(Date.parse(a+"T00:00:00Z")-Date.parse(b+"T00:00:00Z"))/86400000;
type ScheduleProject={id:string;name:string;status:string;start_date:string|null;target_completion:string|null;updated_at:string};
export function reviewTargetDate(project:ScheduleProject,target:string,tasks:FieldTask[],milestones:FieldMilestone[],now:Date){
  if(!isCalendarDate(target))throw Error("Enter a valid proposed target date (YYYY-MM-DD).");
  if(["COMPLETE","CANCELLED"].includes(project.status))throw Error("Closed projects require a human reopening decision.");
  if(project.start_date&&target<project.start_date)throw Error("Target cannot precede the recorded start date.");
  const today=constructionDate(now);
  if(target<today)throw Error("Proposed target cannot precede today's Pacific date.");
  const open=tasks.filter(t=>["OPEN","IN_PROGRESS"].includes(t.status));
  const pending=milestones.filter(m=>!m.completed_at);
  const taskDate=(t:FieldTask)=>t.due_at&&Number.isFinite(Date.parse(t.due_at))?constructionDate(new Date(t.due_at)):null;
  const laterTasks=open.filter(t=>{const due=taskDate(t);return due!==null&&due>target;}).sort((a,b)=>String(a.due_at).localeCompare(String(b.due_at))||a.id.localeCompare(b.id));
  const laterMilestones=pending.filter(m=>m.due_date!==null&&m.due_date>target).sort((a,b)=>String(a.due_date).localeCompare(String(b.due_date))||a.id.localeCompare(b.id));
  return {projectId:project.id,projectName:project.name,projectRevision:project.updated_at,currentTarget:project.target_completion,proposedTarget:target,
    calendarDayChange:project.target_completion&&isCalendarDate(project.target_completion)?dayDifference(target,project.target_completion):null,
    tasksBeyondTarget:laterTasks.length,milestonesBeyondTarget:laterMilestones.length,
    undatedTasks:open.filter(t=>taskDate(t)===null).length,undatedMilestones:pending.filter(m=>!m.due_date).length,
    taskExamples:laterTasks.slice(0,15).map(t=>({id:t.id,title:t.title,dueDate:taskDate(t)})),
    milestoneExamples:laterMilestones.slice(0,15).map(m=>({id:m.id,name:m.name,dueDate:m.due_date})),
    truncated:laterTasks.length>15||laterMilestones.length>15,
    note:"Advisory date comparison only. No dates saved or shifted. Task conflicts and missing dates need human review; no dependency or resource forecast."};
}

type Change=ChangeOrderImpact&{id:string;code:string;revision:number};
export function reviewChangeImpact(project:ProjectBudgetRow,changes:Change[],selectedId:string,recordedCost:number){
  const selected=changes.find(c=>c.id===selectedId&&c.project_id===project.id);
  if(!selected||!["DRAFT","SENT"].includes(selected.status))throw Error("Select a pending change order on this project.");
  if(!Number.isFinite(recordedCost)||!Number.isFinite(selected.amount)||(selected.cost_impact!==null&&!Number.isFinite(selected.cost_impact)))throw Error("Invalid saved financial values.");
  const before=calcProjectBudget(project,changes,recordedCost);
  const after=calcProjectBudget(project,changes.map(c=>c.id===selected.id?{...c,status:"APPROVED"}:c),recordedCost);
  const delta=after.projectedProfit===null||before.projectedProfit===null?null:round2(after.projectedProfit-before.projectedProfit);
  return {selected:{id:selected.id,code:selected.code,revision:selected.revision,status:selected.status,contractChange:selected.amount,costChange:selected.cost_impact},recordedCost,before,ifApproved:after,projectedProfitChange:delta,
    note:"Hypothetical approval only; current contract and original accepted budget are unchanged. Use existing customer approval workflow; missing costs remain unknown."};
}
export type TradeRecord={id:string;name:string;trades:string[];service_area:string|null;status:string;license_number:string|null;license_expires:string|null;insurance_expires:string|null;coi_on_file:boolean;coi_expires:string|null;workers_comp_policy:string|null;workers_comp_expires:string|null};
export function tradeCandidates(rows:TradeRecord[],trade:string,neededDate:string,today:string){
  const term=trade.trim().toLowerCase();
  if(!term||term.length>100)throw Error("Provide a trade or subcontractor name.");
  if(!isCalendarDate(neededDate)||neededDate<today)throw Error("Provide a valid date today or later.");
  const check=(date:string|null)=>!date||!isCalendarDate(date)?"NOT_RECORDED":date<neededDate?"EXPIRES_BEFORE_REQUIRED_DATE":"RECORDED_THROUGH_DATE";
  const matches=rows.filter(r=>r.status==="ACTIVE"&&(r.name.toLowerCase().includes(term)||r.trades.some(t=>t.toLowerCase().includes(term)))).map(r=>{
    const evidence={license:!r.license_number?.trim()?"NOT_RECORDED":check(r.license_expires),insurance:check(r.insurance_expires),coi:r.coi_on_file?check(r.coi_expires):"NOT_RECORDED",workersComp:!r.workers_comp_policy?.trim()?"NOT_RECORDED":check(r.workers_comp_expires)};
    return {id:r.id,name:r.name,trades:r.trades,serviceArea:r.service_area,evidence,reviewFlags:Object.entries(evidence).filter(([,v])=>v!=="RECORDED_THROUGH_DATE").map(([k,v])=>k+": "+v)};
  }).sort((a,b)=>a.reviewFlags.length-b.reviewFlags.length||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
  return {neededDate,matchingRecords:matches.length,candidates:matches.slice(0,25),truncated:matches.length>25,note:"Catalog candidates only. Recorded dates are not independent license, insurance or workers compensation verification. Confirm applicability, service area, availability and quote with the subcontractor before assignment."};
}
