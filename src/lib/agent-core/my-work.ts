import {readCompleteRows} from "./complete-rows";
import type {BusinessOperationContext} from "./context.server";
type Work={id:string;title:string;assigned_to:string|null;status:string;priority:string;due_at:string|null;related_type:string|null;related_id:string|null;related_label:string|null};
const ranks:Record<string,number>={URGENT:0,HIGH:1,MEDIUM:2,LOW:3};
const timestamp=(s:string|null)=>s&&Number.isFinite(Date.parse(s))?Date.parse(s):null;
export function summarizeMyWork(employeeId:string,rows:Work[],now:Date){
 const tasks=rows.filter(r=>r.assigned_to===employeeId&&["OPEN","IN_PROGRESS"].includes(r.status)).map(r=>({...r,dueState:r.due_at===null?"UNSCHEDULED":timestamp(r.due_at)===null?"INVALID_DATE":timestamp(r.due_at)!<now.getTime()?"OVERDUE":"SCHEDULED"}));
 tasks.sort((a,b)=>Number(b.dueState==="OVERDUE")-Number(a.dueState==="OVERDUE")||(ranks[a.priority]??4)-(ranks[b.priority]??4)||(timestamp(a.due_at)??Infinity)-(timestamp(b.due_at)??Infinity)||a.id.localeCompare(b.id));
 return {asOf:now.toISOString(),open:tasks.length,overdue:tasks.filter(t=>t.dueState==="OVERDUE").length,unscheduled:tasks.filter(t=>t.dueState==="UNSCHEDULED").length,invalidDate:tasks.filter(t=>t.dueState==="INVALID_DATE").length,attention:tasks.slice(0,30).map(t=>({id:t.id,title:t.title,status:t.status,priority:t.priority,dueAt:t.due_at,dueState:t.dueState,relatedType:t.related_type,relatedId:t.related_id,relatedLabel:t.related_label})),truncated:tasks.length>30,path:"/os/tasks",note:"Only current employee's saved OPEN/IN_PROGRESS assignments. No task is completed or reassigned; related record access is not granted by this summary."};
}
export async function loadMyWork(ctx:BusinessOperationContext){
 const rows=await readCompleteRows((from,to)=>ctx.supabase.from("tasks").select("id,title,assigned_to,status,priority,due_at,related_type,related_id,related_label",{count:"exact"}).eq("assigned_to",ctx.userId).in("status",["OPEN","IN_PROGRESS"]).order("id").range(from,to));
 return summarizeMyWork(ctx.userId,rows,new Date());
}
