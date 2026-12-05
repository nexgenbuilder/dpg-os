import {z} from "zod";
import type {BusinessOperationContext} from "./context.server";
import {type ReadResult,type AuditSink} from "./executor.server";
import {OPERATOR_VERSION} from "./registry";
import {hasEmployeeOperation} from "./employee-packs";
import {TASK_ACTION_TOOLS,TASK_PROPOSAL_SCOPE,TASK_PROPOSAL_TOOL,taskProposalSchema,taskStatusSchema} from "./external-task-contract";
import {withReleaseSchema,type Database} from "@/lib/release-schema";
type Row=Database["public"]["Tables"]["agent_task_requests"]["Row"];
type Grant={employeeId:string;connectionId:string;revision:number;scopes:readonly string[]};
export function permitsTaskRequests(roles:readonly string[],scopes?:readonly string[]){
 return hasEmployeeOperation(roles,"create_task")&&(!scopes||scopes.includes(TASK_PROPOSAL_SCOPE));
}
function format(r:Row){
 return {requestId:r.id,status:r.status==="PENDING"&&Date.parse(r.expires_at)<=Date.now()?"EXPIRED":r.status,title:r.title,description:r.description,priority:r.priority,dueAt:r.due_at,expiresAt:r.expires_at,taskId:r.status==="APPROVED"?r.id:null,reviewPath:"/os/agents",note:r.status==="APPROVED"?"Task creation was approved and recorded.":r.status==="REJECTED"?"Request rejected. No task was created.":"No task was created by the agent. Employee review is required."};
}
export async function executeExternalTaskTool(ctx:BusinessOperationContext,grant:Grant,name:string,input:unknown,audit:AuditSink):Promise<ReadResult>{
 const executionId=crypto.randomUUID();
 const fail=(code:"FORBIDDEN"|"INVALID_INPUT"|"READ_FAILED"|"AUDIT_UNAVAILABLE",message:string,status:"rejected"|"failed"="rejected"):ReadResult=>({version:OPERATOR_VERSION,executionId,status,error:{code,message}});
 if(!permitsTaskRequests(ctx.roles,grant.scopes)||ctx.userId!==grant.employeeId)return fail("FORBIDDEN","Connection cannot request task creation.");
 if(!TASK_ACTION_TOOLS.some(t=>t.name===name))return fail("FORBIDDEN","Unknown action.");
 const parsed=(name===TASK_PROPOSAL_TOOL?taskProposalSchema:taskStatusSchema).safeParse(input);
 if(!parsed.success||!z.string().uuid().safeParse(parsed.data.request_id).success)return fail("INVALID_INPUT","A valid stable request UUID and exact tool inputs are required.");
 const event={executionId,employeeId:grant.employeeId,connectionId:grant.connectionId,operation:name};
 try{await audit({...event,phase:"started"});}catch{return fail("AUDIT_UNAVAILABLE","Execution audit unavailable.","failed");}
 try{
  const id=parsed.data.request_id;
  const db=withReleaseSchema(ctx.supabase);
  const load=()=>db.from("agent_task_requests").select("*").eq("id",id).eq("employee_id",grant.employeeId).eq("connection_id",grant.connectionId).eq("connection_revision",grant.revision).maybeSingle();
  let existing=await load();
  if(existing.error)throw Error("Unable to check request.");
  if(name===TASK_PROPOSAL_TOOL){
   const v=taskProposalSchema.parse(input),title=v.title.trim(),description=v.description.trim(),due=Date.parse(v.due_at);
   if(!title||title.length>200||description.length>1000||!Number.isFinite(due)||!/T.*(?:Z|[+-]\d\d:\d\d)$/.test(v.due_at))throw new z.ZodError([{code:"custom",path:[],message:"Invalid task details"}]);
   const dueAt=new Date(due).toISOString();
   if(!existing.data){
    if(due<=Date.now())throw new z.ZodError([{code:"custom",path:[],message:"Deadline must be in future"}]);
    const r=await db.from("agent_task_requests").insert({id,employee_id:grant.employeeId,connection_id:grant.connectionId,connection_revision:grant.revision,title,description,priority:v.priority,due_at:dueAt});
    if(r.error&&r.error.code!=="23505")throw Error("Unable to save request.");
    existing=await load();
   }
   const e=existing.data;
   if(existing.error||!e||e.title!==title||e.description!==description||e.priority!==v.priority||Date.parse(e.due_at)!==due)throw new z.ZodError([{code:"custom",path:[],message:"Request ID already used for different details"}]);
  }
  if(!existing.data)throw Error("Request unavailable.");
  await audit({...event,phase:"completed"});
  return {version:OPERATOR_VERSION,executionId,status:"completed",result:format(existing.data)};
 }catch(e){
  try{await audit({...event,phase:"failed"});}catch{return fail("AUDIT_UNAVAILABLE","Execution audit unavailable.","failed");}
  return e instanceof z.ZodError?fail("INVALID_INPUT","Review task details and stable request ID."):fail("READ_FAILED","Task request unavailable; retry the same request ID to check status.","failed");
 }
}
export async function readOwnTaskRequests(ctx:BusinessOperationContext){
 const r=await withReleaseSchema(ctx.supabase).from("agent_task_requests").select("*").eq("employee_id",ctx.userId).order("created_at",{ascending:false}).order("id").limit(25);
 if(r.error)throw Error("Task request storage unavailable.");
 return (r.data??[]).map(v=>({...format(v),connectionId:v.connection_id,connectionRevision:v.connection_revision}));
}
export async function decideExternalTask(ctx:BusinessOperationContext,requestId:string,decision:"APPROVED"|"REJECTED",findConnection:(id:string)=>Promise<{employeeId:string;status:string;expiresAt:number;revision:number;scopes:readonly string[]}|null>){
 const db=withReleaseSchema(ctx.supabase);
 const r=await db.from("agent_task_requests").select("*").eq("id",requestId).eq("employee_id",ctx.userId).maybeSingle();
 if(r.error||!r.data||!permitsTaskRequests(ctx.roles))return null;
 const v=r.data;
 if(v.status===decision)return format(v);
 if(v.status!=="PENDING"||Date.parse(v.expires_at)<=Date.now())return null;
 const c=await findConnection(v.connection_id);
 if(!c||c.employeeId!==ctx.userId||c.status!=="active"||c.expiresAt<=Date.now()||c.revision!==v.connection_revision||!c.scopes.includes(TASK_PROPOSAL_SCOPE))return null;
 const updated=await db.from("agent_task_requests").update({status:decision}).eq("id",v.id).eq("employee_id",ctx.userId).eq("status","PENDING").select("*").maybeSingle();
 if(updated.error||!updated.data)return null;
 return format(updated.data);
}
