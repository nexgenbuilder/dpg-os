import type {BusinessOperationContext} from "./agent-core/context.server";
import {readCompleteRows} from "./agent-core/complete-rows";
import {summarizeCommunicationHistory,summarizeFollowUps,matchCommunicationRecords,RECORD_TYPES,type RecordType,type RecordRef,type CommunicationRow,type ActivityRow,type FollowUpRow} from "./communication-intelligence";
type Db=BusinessOperationContext["supabase"];
const commFields="id,comm_type,direction,status,subject,body,occurred_at,actor_id,contact_id,related_type,related_id" as const;
const activityFields="id,activity_type,title,body,created_at,actor_id,related_type,related_id" as const;
const UUID=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
async function requireActive(db:Db,verifiedId?:string){
 let id=verifiedId;
 if(!id){const r=await db.auth.getUser();if(r.error||!r.data.user)throw Error("Sign in again.");id=r.data.user.id;}
 const p=await db.from("profiles").select("is_active").eq("id",id).maybeSingle();
 if(p.error||p.data?.is_active!==true)throw Error("Active employee profile required.");
}
function checked<T>(r:{data:T|null;error:unknown}){if(r.error)throw Error("Unable to verify linked record.");if(!r.data)throw Error("Selected record is unavailable.");return r.data;}
async function resolveRecord(db:Db,type:RecordType,id:string):Promise<RecordRef>{
 if(!UUID.test(id)||!RECORD_TYPES.includes(type))throw Error("Select an exact saved record ID.");
 if(type==="contact"){const r=checked(await db.from("contacts").select("id,first_name,last_name").eq("id",id).maybeSingle());return {type,id,label:r.first_name+" "+r.last_name};}
 if(type==="lead"){const r=checked(await db.from("leads").select("id,lead_code,first_name,last_name").eq("id",id).maybeSingle());return {type,id,label:r.lead_code+" · "+r.first_name+" "+r.last_name};}
 if(type==="opportunity"){const r=checked(await db.from("opportunities").select("id,opportunity_code,name").eq("id",id).maybeSingle());return {type,id,label:r.opportunity_code+" · "+r.name};}
 const r=checked(await db.from("projects").select("id,project_code,name").eq("id",id).maybeSingle());return {type,id,label:r.project_code+" · "+r.name};
}
export async function loadCommunicationHistory(db:Db,type:RecordType,id:string,verifiedId?:string){
 await requireActive(db,verifiedId);
 const target=await resolveRecord(db,type,id);
 const links:RecordRef[]=[];
 const communications:CommunicationRow[]=[],activities:ActivityRow[]=[];
 if(type==="contact"){
  const [leads,opportunities,projects,direct]=await Promise.all([
   readCompleteRows((from,to)=>db.from("leads").select("id,lead_code,first_name,last_name",{count:"exact"}).eq("relationship_contact_id",id).order("id").range(from,to)),
   readCompleteRows((from,to)=>db.from("opportunities").select("id,opportunity_code,name",{count:"exact"}).eq("contact_id",id).order("id").range(from,to)),
   readCompleteRows((from,to)=>db.from("projects").select("id,project_code,name",{count:"exact"}).eq("contact_id",id).order("id").range(from,to)),
   readCompleteRows((from,to)=>db.from("communications").select(commFields,{count:"exact"}).eq("contact_id",id).order("id").range(from,to))
  ]);
  links.push(...leads.map(r=>({type:"lead" as const,id:r.id,label:r.lead_code+" · "+r.first_name+" "+r.last_name})),...opportunities.map(r=>({type:"opportunity" as const,id:r.id,label:r.opportunity_code+" · "+r.name})),...projects.map(r=>({type:"project" as const,id:r.id,label:r.project_code+" · "+r.name})));
  communications.push(...direct);
 }
 if(links.length>500)throw Error("Contact has more than 500 linked records; review a specific record instead.");
 const selected=[target,...links];
 for(const kind of RECORD_TYPES){
  const ids=selected.filter(r=>r.type===kind).map(r=>r.id);
  for(let i=0;i<ids.length;i+=40){
   const batch=ids.slice(i,i+40);
   const [comms,notes]=await Promise.all([
    readCompleteRows((from,to)=>db.from("communications").select(commFields,{count:"exact"}).eq("related_type",kind).in("related_id",batch).order("id").range(from,to)),
    readCompleteRows((from,to)=>db.from("activities").select(activityFields,{count:"exact"}).eq("related_type",kind).in("related_id",batch).in("activity_type",["CALL","EMAIL","SMS","NOTE","MEETING"]).order("id").range(from,to))
   ]);
   communications.push(...comms);activities.push(...notes);
   if(communications.length+activities.length>20000)throw Error("History exceeds review limit; select a more specific record.");
  }
 }
 const staff=await readCompleteRows((from,to)=>db.from("profiles").select("id,full_name",{count:"exact"}).order("id").range(from,to));
 return summarizeCommunicationHistory(target,links,communications,activities,staff);
}
export async function loadFollowUpReview(db:Db,now=new Date(),verifiedId?:string){
 await requireActive(db,verifiedId);
 const [leads,opps,tasks]=await Promise.all([
  readCompleteRows((from,to)=>db.from("leads").select("id,lead_code,first_name,last_name,status,priority,assigned_to,next_action,next_action_at,last_contact_at",{count:"exact"}).eq("archived",false).in("status",["NEW","CONTACTED","QUALIFYING","QUALIFIED"]).order("id").range(from,to)),
  readCompleteRows((from,to)=>db.from("opportunities").select("id,opportunity_code,name,stage,assigned_to,next_action,next_action_at,last_activity_at",{count:"exact"}).in("stage",["QUALIFIED","SITE_VISIT","DESIGN_SCOPE","ESTIMATE","PROPOSAL","NEGOTIATION"]).order("id").range(from,to)),
  readCompleteRows((from,to)=>db.from("tasks").select("id,title,status,priority,assigned_to,due_at",{count:"exact"}).eq("task_type","FOLLOW_UP").in("status",["OPEN","IN_PROGRESS"]).order("id").range(from,to))
 ]);
 const rows:FollowUpRow[]=[
  ...leads.map(r=>({id:r.id,type:"lead" as const,label:r.first_name+" "+r.last_name,code:r.lead_code,status:r.status,priority:r.priority,assignee:r.assigned_to,action:r.next_action,due:r.next_action_at,lastContact:r.last_contact_at})),
  ...opps.map(r=>({id:r.id,type:"opportunity" as const,label:r.name,code:r.opportunity_code,status:r.stage,priority:null,assignee:r.assigned_to,action:r.next_action,due:r.next_action_at,lastContact:r.last_activity_at})),
  ...tasks.map(r=>({id:r.id,type:"task" as const,label:r.title,code:null,status:r.status,priority:r.priority,assignee:r.assigned_to,action:r.title,due:r.due_at,lastContact:null}))
 ];
 return summarizeFollowUps(rows,now);
}

export async function findCommunicationRecords(db:Db,kind:RecordType|"all",term:string,verifiedId?:string){
 await requireActive(db,verifiedId);
 if(term.trim().length<2||term.length>150)throw Error("Enter a record name or code (2–150 characters).");
 const [contacts,leads,opps,projects]=await Promise.all([
  kind==="all"||kind==="contact"?readCompleteRows((from,to)=>db.from("contacts").select("id,first_name,last_name",{count:"exact"}).order("id").range(from,to)):[],
  kind==="all"||kind==="lead"?readCompleteRows((from,to)=>db.from("leads").select("id,lead_code,first_name,last_name",{count:"exact"}).order("id").range(from,to)):[],
  kind==="all"||kind==="opportunity"?readCompleteRows((from,to)=>db.from("opportunities").select("id,opportunity_code,name",{count:"exact"}).order("id").range(from,to)):[],
  kind==="all"||kind==="project"?readCompleteRows((from,to)=>db.from("projects").select("id,project_code,name",{count:"exact"}).order("id").range(from,to)):[]
 ]);
 return matchCommunicationRecords([
  ...contacts.map(r=>({type:"contact" as const,id:r.id,label:r.first_name+" "+r.last_name})),
  ...leads.map(r=>({type:"lead" as const,id:r.id,label:r.lead_code+" · "+r.first_name+" "+r.last_name})),
  ...opps.map(r=>({type:"opportunity" as const,id:r.id,label:r.opportunity_code+" · "+r.name})),
  ...projects.map(r=>({type:"project" as const,id:r.id,label:r.project_code+" · "+r.name}))
 ],term);
}
