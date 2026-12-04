import { materialProgress, type MaterialValueInput } from "./project-materials";
export const LIVE_PROJECT_STATUSES = ["PRECONSTRUCTION","SCHEDULED","ACTIVE","ON_HOLD","PUNCH_LIST"] as const;
export type FieldProject = {id:string;name:string;project_code:string;status:string;current_phase:string|null;progress:number;target_completion:string|null;actual_completion:string|null;project_manager_id:string|null};
export type FieldTask = {id:string;title:string;status:string;priority:string;due_at:string|null;assigned_to:string|null};
export type FieldMilestone = {id:string;name:string;due_date:string|null;completed_at:string|null;sort_order:number};
export type FieldMaterial = MaterialValueInput & {is_archived:boolean;reconciled_to_id:string|null;scope_name:string|null};
export type FieldChange = {id:string;code:string;status:string;cost_impact:number|null;revision:number};
const priorities=["URGENT","HIGH","MEDIUM","LOW"];
const priority=(s:string)=>{const i=priorities.indexOf(s);return i<0?priorities.length:i;};
const timestamp=(s:string|null)=>s&&Number.isFinite(Date.parse(s))?Date.parse(s):Infinity;
const dateOrder=(a:string|null,b:string|null)=>(a??"9999").localeCompare(b??"9999");
export function constructionDate(now:Date){
  const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
  const part=(t:string)=>parts.find(p=>p.type===t)?.value??"";
  return part("year")+"-"+part("month")+"-"+part("day");
}
export function summarizeAllocation(materials:FieldMaterial[]){
  const active=materials.filter(m=>!m.is_archived&&!m.reconciled_to_id);
  const shortages=active.map(m=>({id:m.id,name:m.name,scope:m.scope_name,unit:m.unit_code,responsibility:m.responsibility,required:Number(m.quantity_required),allocated:Number(m.quantity_allocated),consumed:Number(m.quantity_consumed),remaining:materialProgress(m).remaining})).filter(m=>m.remaining>0).sort((a,b)=>Number(b.responsibility==="DPG")-Number(a.responsibility==="DPG")||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
  return {active:active.length,needsAllocation:shortages.length,dpgNeedsAllocation:shortages.filter(m=>m.responsibility==="DPG").length,otherNeedsAllocation:shortages.filter(m=>m.responsibility!=="DPG").length,shortages:shortages.slice(0,25),truncated:shortages.length>25};
}
/** Saved record exceptions, not a critical-path forecast. */
export function buildConstructionBrief(project:FieldProject,tasks:FieldTask[],milestones:FieldMilestone[],materials:FieldMaterial[],changes:FieldChange[],now:Date){
  const today=constructionDate(now),horizon=new Date(now.getTime()+7*86400000),horizonDate=constructionDate(horizon);
  const open=tasks.filter(t=>t.status==="OPEN"||t.status==="IN_PROGRESS").sort((a,b)=>Number(timestamp(b.due_at)<now.getTime())-Number(timestamp(a.due_at)<now.getTime())||priority(a.priority)-priority(b.priority)||timestamp(a.due_at)-timestamp(b.due_at)||a.id.localeCompare(b.id));
  const overdue=open.filter(t=>timestamp(t.due_at)<now.getTime());
  const pending=milestones.filter(m=>!m.completed_at).sort((a,b)=>dateOrder(a.due_date,b.due_date)||a.sort_order-b.sort_order||a.id.localeCompare(b.id));
  const late=pending.filter(m=>m.due_date!==null&&m.due_date<today);
  const allocation=summarizeAllocation(materials);
  const pendingChanges=changes.filter(c=>c.status==="DRAFT"||c.status==="SENT").sort((a,b)=>a.code.localeCompare(b.code)||a.id.localeCompare(b.id));
  const missing=changes.filter(c=>c.status==="APPROVED"&&c.cost_impact===null);
  const live=(LIVE_PROJECT_STATUSES as readonly string[]).includes(project.status);
  const targetPast=live&&!project.actual_completion&&project.target_completion!==null&&project.target_completion<today;
  const flags=[
    ...(targetPast?["RECORDED_TARGET_PASSED"]:[]),
    ...(live&&project.status==="ON_HOLD"?["ON_HOLD"]:[]),
    ...(live&&!project.project_manager_id?["NO_PROJECT_MANAGER"]:[]),
    ...(live&&!project.target_completion?["NO_TARGET_DATE"]:[]),
    ...(live&&!milestones.length?["NO_MILESTONES_RECORDED"]:[]),
    ...(live&&!allocation.active?["NO_ACTIVE_MATERIAL_PLAN"]:[]),
    ...(overdue.length?["OVERDUE_TASKS"]:[]),
    ...(late.length?["OVERDUE_MILESTONES"]:[]),
    ...(allocation.dpgNeedsAllocation?["DPG_MATERIAL_ALLOCATION_PENDING"]:[]),
    ...(pendingChanges.length?["CHANGE_ORDERS_PENDING"]:[]),
    ...(missing.length?["APPROVED_CHANGE_COST_MISSING"]:[]),
    ...(open.some(t=>!t.assigned_to)?["UNASSIGNED_TASKS"]:[]),
  ];
  return {asOf:now.toISOString(),localDate:today,project,flags,targetPast,
    tasks:{open:open.length,overdue:overdue.length,dueNext7Days:open.filter(t=>timestamp(t.due_at)>=now.getTime()&&timestamp(t.due_at)<=horizon.getTime()).length,unassigned:open.filter(t=>!t.assigned_to).length,attention:open.slice(0,15),truncated:open.length>15},
    milestones:{recorded:milestones.length,pending:pending.length,overdue:late.length,dueNext7Days:pending.filter(m=>m.due_date!==null&&m.due_date>=today&&m.due_date<=horizonDate).length,next:pending[0]??null,attention:pending.slice(0,15),truncated:pending.length>15},
    materials:allocation,changes:{pending:pendingChanges.length,approved:changes.filter(c=>c.status==="APPROVED").length,approvedMissingCost:missing.length,attention:[...pendingChanges,...missing].slice(0,15),truncated:pendingChanges.length+missing.length>15},
    note:"Employee-visible saved records. Allocation is not delivery or on-site stock. Passed target dates are recorded exceptions, not forecasts. Missing records or no flags do not establish readiness. Reads are not a transactional snapshot."};
}
