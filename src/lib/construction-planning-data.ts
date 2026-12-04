import type {BusinessOperationContext} from "./agent-core/context.server";
import {readCompleteRows} from "./agent-core/complete-rows";
import {constructionDate} from "./construction-brief";
import {reviewTargetDate,reviewChangeImpact,tradeCandidates} from "./construction-planning";
type Db=BusinessOperationContext["supabase"];
async function permission(db:Db){
  const r=await db.rpc("can_write",{_module:"projects"});
  if(r.error||r.data!==true)throw Error("Project management permission required.");
}
export async function previewProjectTarget(db:Db,id:string,target:string,now=new Date()){
  await permission(db);
  const p=await db.from("projects").select("id,name,status,start_date,target_completion,updated_at").eq("id",id).maybeSingle();
  if(p.error)throw Error("Unable to retrieve project.");
  if(!p.data)throw Error("Project not found.");
  const [tasks,milestones]=await Promise.all([
    readCompleteRows((from,to)=>db.from("tasks").select("id,title,status,priority,due_at,assigned_to",{count:"exact"}).eq("related_type","project").eq("related_id",id).in("status",["OPEN","IN_PROGRESS"]).order("id").range(from,to)),
    readCompleteRows((from,to)=>db.from("project_milestones").select("id,name,due_date,completed_at,sort_order",{count:"exact"}).eq("project_id",id).order("id").range(from,to))
  ]);
  return reviewTargetDate(p.data,target,tasks,milestones,now);
}
export async function previewSavedChange(db:Db,id:string,code:string){
  const allowed=await db.rpc("can_manage_change_orders");
  if(allowed.error||allowed.data!==true)throw Error("Change-order management permission required.");
  if(!code.trim())throw Error("Choose a saved change-order code.");
  const p=await db.from("projects").select("id,name,status,contract_value,estimated_cost,updated_at").eq("id",id).maybeSingle();
  if(p.error)throw Error("Unable to retrieve project.");
  if(!p.data||["COMPLETE","CANCELLED"].includes(p.data.status))throw Error("Choose an open project.");
  const [changes,expenses]=await Promise.all([
    readCompleteRows((from,to)=>db.from("change_orders").select("id,project_id,code,status,amount,cost_impact,revision",{count:"exact"}).eq("project_id",id).order("id").range(from,to)),
    readCompleteRows((from,to)=>db.from("expenses").select("id,amount",{count:"exact"}).eq("project_id",id).order("id").range(from,to))
  ]);
  const matching=changes.filter(c=>c.code.toLowerCase()===code.trim().toLowerCase());
  if(matching.length!==1)throw Error("Choose an exact, unambiguous saved change-order code.");
  return {projectId:id,projectName:p.data.name,projectRevision:p.data.updated_at,...reviewChangeImpact(p.data,changes,matching[0]!.id,expenses.reduce((s,e)=>s+Number(e.amount),0))};
}
export async function findTradeCandidates(db:Db,trade:string,neededDate:string,now=new Date()){
  await permission(db);
  const rows=await readCompleteRows((from,to)=>db.from("subcontractors").select("id,name,trades,service_area,status,license_number,license_expires,insurance_expires,coi_on_file,coi_expires,workers_comp_policy,workers_comp_expires",{count:"exact"}).eq("status","ACTIVE").order("id").range(from,to));
  return tradeCandidates(rows,trade,neededDate,constructionDate(now));
}
