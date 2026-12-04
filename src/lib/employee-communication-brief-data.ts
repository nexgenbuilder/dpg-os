import type {BusinessOperationContext} from "./agent-core/context.server";
import {readCompleteRows} from "./agent-core/complete-rows";
import {buildEmployeeBrief,type BriefCommunication} from "./employee-communication-brief";
type Db=BusinessOperationContext["supabase"];
async function activeIdentity(db:Db,verifiedId?:string){
 let id=verifiedId;
 if(!id){const r=await db.auth.getUser();if(r.error||!r.data.user)throw Error("Sign in again.");id=r.data.user.id;}
 const p=await db.from("profiles").select("is_active").eq("id",id).maybeSingle();
 if(p.error||p.data?.is_active!==true)throw Error("Active employee profile required.");
 return id;
}
export async function loadEmployeeCommunicationBrief(db:Db,now=new Date(),verifiedId?:string){
 const id=await activeIdentity(db,verifiedId);
 const [mentions,notifications,tasks]=await Promise.all([
  readCompleteRows((from,to)=>db.from("communication_mentions").select("id,communication_id,mentioned_user_id,mentioned_by,created_at",{count:"exact"}).eq("mentioned_user_id",id).order("id").range(from,to)),
  readCompleteRows((from,to)=>db.from("notifications").select("id,user_id,title,body,event_type,is_read,created_at",{count:"exact"}).eq("user_id",id).order("id").range(from,to)),
  readCompleteRows((from,to)=>db.from("tasks").select("id,assigned_to,title,description,task_type,status,priority,due_at,related_type,related_id,related_label",{count:"exact"}).eq("assigned_to",id).in("status",["OPEN","IN_PROGRESS"]).order("id").range(from,to))
 ]);
 const comms:BriefCommunication[]=[];
 const ids=[...new Set(mentions.map(m=>m.communication_id))];
 for(let i=0;i<ids.length;i+=40){
  comms.push(...await readCompleteRows((from,to)=>db.from("communications").select("id,comm_type,direction,status,subject,body,occurred_at,actor_id,related_type,related_id,related_label",{count:"exact"}).in("id",ids.slice(i,i+40)).order("id").range(from,to)));
 }
 const staff=await readCompleteRows((from,to)=>db.from("profiles").select("id,full_name",{count:"exact"}).order("id").range(from,to));
 return buildEmployeeBrief(id,mentions,comms,notifications,tasks,staff,now);
}
/** Browser-only explicit acknowledgment of an alert, never a task or message. */
export async function markOwnAlertRead(db:Db,id:string){
 const actor=await activeIdentity(db);
 const r=await db.from("notifications").update({is_read:true}).eq("id",id).eq("user_id",actor).select("id").maybeSingle();
 if(r.error||!r.data)throw Error("Alert unavailable or permission denied.");
 return r.data.id;
}
