import type {BusinessOperationContext} from "./agent-core/context.server";
import {readCompleteRows} from "./agent-core/complete-rows";
import {FIELD_REPORT_TYPE,HANDOFF_PREFIX,validateFieldReport,validateHandoff,summarizeFieldReports,fieldReportFromMetadata,type FieldReportInput,type HandoffInput} from "./field-reports";
type Db=BusinessOperationContext["supabase"];
async function projectRecord(db:Db,id:string){
  const r=await db.from("projects").select("id,name,status,progress").eq("id",id).maybeSingle();
  if(r.error)throw Error("Unable to load project.");
  if(!r.data)throw Error("Project unavailable.");
  return r.data;
}
async function activeActor(db:Db){
  const user=await db.auth.getUser();
  if(user.error||!user.data.user)throw Error("Sign in again.");
  const id=user.data.user.id;
  const [profile,permission]=await Promise.all([db.from("profiles").select("id,is_active").eq("id",id).maybeSingle(),db.rpc("can_write",{_module:"work"})]);
  if(profile.error||permission.error||profile.data?.is_active!==true||permission.data!==true)throw Error("Active employee work permission required.");
  return id;
}
export async function loadFieldReports(db:Db,projectId:string){
  const project=await projectRecord(db,projectId);
  const rows=await readCompleteRows((from,to)=>db.from("activities").select("id,actor_id,created_at,metadata",{count:"exact"}).eq("related_type","project").eq("related_id",projectId).eq("activity_type",FIELD_REPORT_TYPE).order("id").range(from,to));
  const staff=await readCompleteRows((from,to)=>db.from("profiles").select("id,full_name,is_active",{count:"exact"}).order("id").range(from,to));
  const handoffs=await readCompleteRows((from,to)=>db.from("tasks").select("id,title,description,status,assigned_to,due_at,priority",{count:"exact"}).eq("related_type","project").eq("related_id",projectId).eq("task_type","PROJECT").like("description",HANDOFF_PREFIX+"%").order("id").range(from,to));
  const reports=summarizeFieldReports(rows,staff),names=new Map(staff.map(s=>[s.id,s.full_name]));
  const open=handoffs.filter(h=>h.status==="OPEN"||h.status==="IN_PROGRESS").sort((a,b)=>(a.due_at??"9999").localeCompare(b.due_at??"9999")||a.id.localeCompare(b.id));
  const knownReports=new Set(rows.filter(r=>fieldReportFromMetadata(r.metadata)).map(r=>r.id));
  return {project,...reports,handoffs:{recorded:handoffs.length,open:open.length,attention:open.slice(0,20).map(h=>{const ref=h.description?.split("\n")[0]?.slice(HANDOFF_PREFIX.length)??"";return {id:h.id,title:h.title,status:h.status,assignedTo:h.assigned_to,assignedName:h.assigned_to?names.get(h.assigned_to)??null:null,dueAt:h.due_at,priority:h.priority,reportId:knownReports.has(ref)?ref:null};}),truncated:open.length>20},handoffNote:"Linked by a report ID in the existing task description; this is a coordination task, not proof of receipt or acceptance."};
}
export async function saveFieldReport(db:Db,projectId:string,id:string,input:FieldReportInput){
  const actor=await activeActor(db),project=await projectRecord(db,projectId);
  if(project.status==="CANCELLED")throw Error("Cancelled projects are read-only for new field reports.");
  const report=validateFieldReport(input,new Date());
  const payload={id,activity_type:FIELD_REPORT_TYPE,related_type:"project",related_id:projectId,actor_id:actor,title:"Field report · "+report.reportDate,body:report.workPerformed,metadata:{version:1,...report}};
  const r=await db.from("activities").insert(payload).select("id").single();
  if(r.error)throw Error(r.error.code==="23505"?"This report ID already exists. Refresh the report history before retrying.":r.error.message);
  return r.data.id;
}
export async function saveFieldHandoff(db:Db,projectId:string,reportId:string,taskId:string,input:HandoffInput){
  const actor=await activeActor(db),project=await projectRecord(db,projectId);
  if(["COMPLETE","CANCELLED"].includes(project.status))throw Error("Reopen the project before assigning new work.");
  const handoff=validateHandoff(input,new Date());
  const [report,assignee]=await Promise.all([db.from("activities").select("id,metadata").eq("id",reportId).eq("related_type","project").eq("related_id",projectId).eq("activity_type",FIELD_REPORT_TYPE).maybeSingle(),db.from("profiles").select("id,is_active").eq("id",handoff.assignedTo).maybeSingle()]);
  if(report.error||!report.data||!fieldReportFromMetadata(report.data.metadata))throw Error("Choose a valid saved report on this project.");
  if(assignee.error||assignee.data?.is_active!==true)throw Error("Selected employee is not active.");
  const r=await db.from("tasks").insert({id:taskId,title:handoff.title,description:HANDOFF_PREFIX+reportId+"\n"+handoff.description,task_type:"PROJECT",priority:handoff.priority,due_at:handoff.dueAt,assigned_to:handoff.assignedTo,created_by:actor,status:"OPEN",related_type:"project",related_id:projectId,related_label:project.name}).select("id").single();
  if(r.error)throw Error(r.error.code==="23505"?"This task ID already exists. Refresh tasks before retrying.":r.error.message);
  return r.data.id;
}
