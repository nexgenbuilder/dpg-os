import type { BusinessOperationContext } from "./agent-core/context.server";
import { readCompleteRows } from "./agent-core/complete-rows";
import { buildConstructionBrief, summarizeAllocation, LIVE_PROJECT_STATUSES, type FieldProject } from "./construction-brief";
import type { Database } from "../integrations/supabase/types";
type Db=BusinessOperationContext["supabase"];
const fields="id,name,project_code,status,current_phase,progress,target_completion,actual_completion,project_manager_id" as const;
const materialFields="id,project_id,name,scope_name,unit_code,responsibility,quantity_required,quantity_allocated,quantity_consumed,unit_cost,is_archived,reconciled_to_id" as const;
async function materialRows(db:Db,ids:string[]){
  return readCompleteRows((from,to)=>db.from("project_materials").select(materialFields,{count:"exact"}).in("project_id",ids).eq("is_archived",false).is("reconciled_to_id",null).order("id").range(from,to));
}
export async function loadAllocationBrief(db:Db,projectId:string){
  return summarizeAllocation(await materialRows(db,[projectId]));
}
export async function loadConstructionBriefs(db:Db,projects:FieldProject[],now=new Date()){
  const result:ReturnType<typeof buildConstructionBrief>[]=[];
  for(let offset=0;offset<projects.length;offset+=40){
    const batch=projects.slice(offset,offset+40),ids=batch.map(p=>p.id);
    const [tasks,milestones,materials,changes]=await Promise.all([
      readCompleteRows((from,to)=>db.from("tasks").select("id,title,status,priority,due_at,assigned_to,related_id",{count:"exact"}).eq("related_type","project").in("related_id",ids).in("status",["OPEN","IN_PROGRESS"]).order("id").range(from,to)),
      readCompleteRows((from,to)=>db.from("project_milestones").select("id,project_id,name,due_date,completed_at,sort_order",{count:"exact"}).in("project_id",ids).order("id").range(from,to)),
      materialRows(db,ids),
      readCompleteRows((from,to)=>db.from("change_orders").select("id,project_id,code,status,cost_impact,revision",{count:"exact"}).in("project_id",ids).order("id").range(from,to)),
    ]);
    for(const p of batch)result.push(buildConstructionBrief(p,tasks.filter(r=>r.related_id===p.id),milestones.filter(r=>r.project_id===p.id),materials.filter(r=>r.project_id===p.id),changes.filter(r=>r.project_id===p.id),now));
  }
  return result;
}
export async function loadConstructionBrief(db:Db,projectId:string,now=new Date()){
  const r=await db.from("projects").select(fields).eq("id",projectId).maybeSingle();
  if(r.error)throw new Error("Unable to read project.");
  if(!r.data)return null;
  return (await loadConstructionBriefs(db,[r.data],now))[0]??null;
}
export async function loadConstructionPortfolio(db:Db,now=new Date()){
  const statuses:Database["public"]["Enums"]["project_status"][]=[...LIVE_PROJECT_STATUSES];
  const projects=await readCompleteRows((from,to)=>db.from("projects").select(fields,{count:"exact"}).in("status",statuses).order("id").range(from,to));
  if(projects.length>500)throw new Error("Portfolio exceeds the 500-project review limit. Review one project instead.");
  const briefs=await loadConstructionBriefs(db,projects,now);
  const ranked=briefs.map(b=>({project:b.project,flags:b.flags,targetPast:b.targetPast,overdueTasks:b.tasks.overdue,overdueMilestones:b.milestones.overdue,dpgMaterialShortages:b.materials.dpgNeedsAllocation,pendingChanges:b.changes.pending,approvedMissingCost:b.changes.approvedMissingCost,unassignedTasks:b.tasks.unassigned})).sort((a,b)=>Number(b.targetPast)-Number(a.targetPast)||b.overdueMilestones-a.overdueMilestones||b.overdueTasks-a.overdueTasks||b.dpgMaterialShortages-a.dpgMaterialShortages||b.flags.length-a.flags.length||a.project.id.localeCompare(b.project.id));
  return {asOf:now.toISOString(),projectCount:briefs.length,projectsWithFlags:ranked.filter(r=>r.flags.length).length,passedTargets:ranked.filter(r=>r.targetPast).length,overdueTasks:ranked.reduce((s,r)=>s+r.overdueTasks,0),overdueMilestones:ranked.reduce((s,r)=>s+r.overdueMilestones,0),dpgMaterialShortages:ranked.reduce((s,r)=>s+r.dpgMaterialShortages,0),pendingChanges:ranked.reduce((s,r)=>s+r.pendingChanges,0),projects:ranked.slice(0,30),truncated:ranked.length>30,note:"Employee-visible live projects. Counts describe saved records, not confirmed delays or deliveries."};
}
