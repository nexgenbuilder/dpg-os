import {expect,it} from "vitest";
import {buildEmployeeBrief,type BriefTask,type BriefCommunication} from "./employee-communication-brief";
const now=new Date("2026-12-03T20:00:00Z"),created=now.toISOString();
const mention={id:"m1",communication_id:"c1",mentioned_user_id:"u",mentioned_by:"staff",created_at:created};
const comm:BriefCommunication={id:"c1",comm_type:"NOTE",direction:"INTERNAL",status:"LOGGED",subject:"Material issue",body:"Review delivery",occurred_at:created,actor_id:"staff",related_type:"project",related_id:"p",related_label:"Patio"};
const notification={id:"n1",user_id:"u",title:"Tagged",body:null,event_type:"mention",is_read:false,created_at:created};
const task:BriefTask={id:"t1",assigned_to:"u",title:"Call supplier",description:null,task_type:"FOLLOW_UP",status:"IN_PROGRESS",priority:"HIGH",due_at:"2026-12-02T20:00:00Z",related_type:"project",related_id:"p",related_label:"Patio"};
it("isolates current employee even if a wider RLS result is supplied",()=>{
 const r=buildEmployeeBrief("u",[mention,{...mention,id:"m2",mentioned_user_id:"other",communication_id:"secret"},{...mention,id:"m3",communication_id:"missing"}],[comm,{...comm,id:"secret",body:"Other employee"}],[notification,{...notification,id:"n2",user_id:"other"}],[task,{...task,id:"t2",assigned_to:"other"},{...task,id:"done",status:"COMPLETED"}],[{id:"staff",full_name:"Supervisor"}],now);
 expect(r.mentions).toMatchObject({total:2,unavailable:1,count:1,items:[{taggedBy:"Supervisor",communicationId:"c1"}]});
 expect(r.notifications).toMatchObject({total:1,unread:1,unreadMentionAlerts:1});
 expect(r.work).toMatchObject({open:1,overdue:1,followUps:1});
 expect(JSON.stringify(r)).not.toContain("Other employee");
});
it("does not treat read notification as completed work or acknowledged mention",()=>{
 const r=buildEmployeeBrief("u",[mention],[comm],[{...notification,is_read:true}],[task],[],now);
 expect(r.notifications.unread).toBe(0);expect(r.mentions.count).toBe(1);expect(r.work.open).toBe(1);
});
it("ranks overdue work before unscheduled and bounds excerpts",()=>{
 const r=buildEmployeeBrief("u",[mention],[{...comm,body:"x".repeat(1501)}],[],[{...task,id:"urgent",priority:"URGENT",due_at:null},task],[],now);
 expect(r.work.attention.items.map(t=>t.id)).toEqual(["t1","urgent"]);
 expect(r.mentions.items[0]?.excerptTruncated).toBe(true);
});
