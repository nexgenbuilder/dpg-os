import {expect,it} from "vitest";
import {summarizeCommunicationHistory,summarizeFollowUps,matchCommunicationRecords,type CommunicationRow,type FollowUpRow} from "./communication-intelligence";
const target={type:"contact" as const,id:"c",label:"Customer"};
const linked={type:"project" as const,id:"p",label:"Patio"};
const row:CommunicationRow={id:"a",comm_type:"EMAIL",direction:"OUTBOUND",status:"DRAFT_LOGGED",subject:"Draft",body:"Not sent",occurred_at:"2026-12-03T20:00:00Z",actor_id:"u",contact_id:"c",related_type:"project",related_id:"p"};
it("deduplicates joined history, separates drafts and notes, excludes conflicting contacts",()=>{
 const r=summarizeCommunicationHistory(target,[linked],[row,row,{...row,id:"in",direction:"INBOUND",status:"LOGGED"},{...row,id:"conflict",contact_id:"other",body:"Do not include"},{...row,id:"unlinked",contact_id:null,related_id:"other"}],[{id:"note",activity_type:"CALL",title:"Phone note",body:"Recorded discussion",created_at:"2026-12-03T21:00:00Z",actor_id:"u",related_type:"project",related_id:"p"}],[{id:"u",full_name:"Employee"}]);
 expect(r).toMatchObject({communications:2,activityNotes:1,drafts:1,loggedInbound:1,loggedOutbound:0,conflictingContactLinks:1});
 expect(r.history.items.map(x=>x.id)).toEqual(["note","a","in"]);
 expect(r.history.items[0]?.recordedBy).toBe("Employee");
});
it("does not include other projects when reviewing one project",()=>{
 const r=summarizeCommunicationHistory(linked,[],[row,{...row,id:"other",related_id:"other"}],[],[]);
 expect(r.communications).toBe(1);
});
it("separates overdue, unscheduled and invalid dates from future work",()=>{
 const base:FollowUpRow={id:"a",type:"lead",label:"Lead",code:"L1",status:"NEW",priority:"HIGH",assignee:null,action:null,due:null,lastContact:null};
 const r=summarizeFollowUps([base,{...base,id:"b",due:"2026-12-02T00:00:00Z"},{...base,id:"c",due:"2026-12-04T00:00:00Z"},{...base,id:"d",due:"bad"},{...base,id:"t",type:"task",due:"2026-12-01T00:00:00Z"}],new Date("2026-12-03T00:00:00Z"));
 expect(r.leads).toEqual({overdue:1,unscheduled:1,invalidDate:1,scheduled:1});
 expect(r.tasks.overdue).toBe(1);expect(r.attention.items.map(x=>x.id)).toEqual(["t","b","a","d"]);
});

it("finds full names and project codes without guessing among duplicate names",()=>{
 const records=[{type:"contact" as const,id:"1",label:"Alex Smith"},{type:"contact" as const,id:"2",label:"Alex Smith"},{type:"project" as const,id:"3",label:"P-100 · Patio"}];
 expect(matchCommunicationRecords(records,"alex smith").matches.count).toBe(2);
 expect(matchCommunicationRecords(records,"p-100").matches.items[0]?.id).toBe("3");
 expect(()=>matchCommunicationRecords(records," ")).toThrow();
});
