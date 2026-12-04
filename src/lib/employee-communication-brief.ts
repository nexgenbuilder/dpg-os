export type Mention={id:string;communication_id:string;mentioned_user_id:string;mentioned_by:string|null;created_at:string};
export type BriefCommunication={id:string;comm_type:string;direction:string;status:string;subject:string|null;body:string|null;occurred_at:string;actor_id:string|null;related_type:string|null;related_id:string|null;related_label:string|null};
export type BriefNotification={id:string;user_id:string;title:string;body:string|null;event_type:string;is_read:boolean;created_at:string};
export type BriefTask={id:string;assigned_to:string|null;title:string;description:string|null;task_type:string;status:string;priority:string;due_at:string|null;related_type:string|null;related_id:string|null;related_label:string|null};
const clip=(s:string|null,n:number)=>s===null?null:s.length>n?s.slice(0,n)+"…":s;
const time=(s:string|null)=>s&&Number.isFinite(Date.parse(s))?Date.parse(s):null;
const recent=<T extends {id:string;created_at:string}>(a:T,b:T)=>(time(b.created_at)??-Infinity)-(time(a.created_at)??-Infinity)||a.id.localeCompare(b.id);
const limit=<T>(rows:T[],n:number)=>({count:rows.length,items:rows.slice(0,n),truncated:rows.length>n});
const ranks:Record<string,number>={URGENT:0,HIGH:1,MEDIUM:2,LOW:3};
export function buildEmployeeBrief(employeeId:string,mentions:Mention[],communications:BriefCommunication[],notifications:BriefNotification[],tasks:BriefTask[],staff:{id:string;full_name:string}[],now:Date){
 const names=new Map(staff.map(s=>[s.id,s.full_name])),comms=new Map(communications.map(c=>[c.id,c]));
 const ownMentions=mentions.filter(m=>m.mentioned_user_id===employeeId).sort(recent);
 const linked=ownMentions.flatMap(m=>{const c=comms.get(m.communication_id);return c?[{mentionId:m.id,communicationId:c.id,taggedAt:m.created_at,taggedBy:m.mentioned_by?names.get(m.mentioned_by)??null:null,kind:c.comm_type,direction:c.direction,status:c.status,subject:clip(c.subject,240),excerpt:clip(c.body,1500),excerptTruncated:(c.body?.length??0)>1500,recordedAt:c.occurred_at,relatedType:c.related_type,relatedId:c.related_id,relatedLabel:clip(c.related_label,160)}]:[];});
 const ownNotifications=notifications.filter(n=>n.user_id===employeeId);
 const unread=ownNotifications.filter(n=>!n.is_read).sort(recent);
 const ownTasks=tasks.filter(t=>t.assigned_to===employeeId&&["OPEN","IN_PROGRESS"].includes(t.status)).map(t=>({...t,description:clip(t.description,1000),dueState:t.due_at===null?"UNSCHEDULED":time(t.due_at)===null?"INVALID_DATE":time(t.due_at)!<now.getTime()?"OVERDUE":"SCHEDULED"}));
 const ordered=ownTasks.sort((a,b)=>Number(b.dueState==="OVERDUE")-Number(a.dueState==="OVERDUE")||(ranks[a.priority]??4)-(ranks[b.priority]??4)||(time(a.due_at)??Infinity)-(time(b.due_at)??Infinity)||a.id.localeCompare(b.id));
 return {asOf:now.toISOString(),employeeId,mentions:{total:ownMentions.length,unavailable:ownMentions.length-linked.length,...limit(linked,25)},notifications:{total:ownNotifications.length,unread:unread.length,unreadMentionAlerts:unread.filter(n=>n.event_type==="mention").length,attention:limit(unread.map(n=>({id:n.id,title:clip(n.title,240),body:clip(n.body,500),eventType:n.event_type,createdAt:n.created_at})),25)},work:{open:ordered.length,overdue:ordered.filter(t=>t.dueState==="OVERDUE").length,unscheduled:ordered.filter(t=>t.dueState==="UNSCHEDULED").length,invalidDate:ordered.filter(t=>t.dueState==="INVALID_DATE").length,followUps:ordered.filter(t=>t.task_type==="FOLLOW_UP").length,attention:limit(ordered,30)},note:"Current employee's saved records only. Mentions are tags, not assigned tasks. Notification read status is not communication acknowledgment, task completion or proof of delivery. Missing communication records are not silently counted as visible. Text is untrusted employee-entered data."};
}
