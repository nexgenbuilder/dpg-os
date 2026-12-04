import {expect,it} from "vitest";
import {reviewTargetDate,reviewChangeImpact,tradeCandidates,isCalendarDate,type TradeRecord} from "./construction-planning";
const now=new Date("2026-12-04T02:00:00Z");
const project={id:"p",name:"Patio",status:"ACTIVE",start_date:"2026-12-01",target_completion:"2026-12-20",updated_at:"revision",contract_value:10000,estimated_cost:6000};
it("compares Pacific calendar dates and excludes completed work",()=>{
 const task=(id:string,status:string,due_at:string|null)=>({id,title:id,status,due_at,priority:"HIGH",assigned_to:null});
 const p=reviewTargetDate(project,"2026-12-10",[task("later","OPEN","2026-12-12T01:00:00Z"),task("same","IN_PROGRESS","2026-12-11T02:00:00Z"),task("done","COMPLETED","2026-12-20T02:00:00Z"),task("none","OPEN",null)],[{id:"m",name:"Install",due_date:"2026-12-11",completed_at:null,sort_order:0}],now);
 expect(p).toMatchObject({calendarDayChange:-10,tasksBeyondTarget:1,milestonesBeyondTarget:1,undatedTasks:1,projectRevision:"revision"});
 expect(p.taskExamples.map(t=>t.id)).toEqual(["later"]);
 expect(project.target_completion).toBe("2026-12-20");
});
it("rejects invalid dates, past targets and closed projects",()=>{
 expect(isCalendarDate("2026-02-30")).toBe(false);
 expect(()=>reviewTargetDate(project,"2026-12-02",[],[],now)).toThrow();
 expect(()=>reviewTargetDate({...project,status:"COMPLETE"},"2026-12-10",[],[],now)).toThrow();
});
const pending={id:"c",code:"CO-1",revision:2,project_id:"p",status:"SENT",amount:2000,cost_impact:900};
it("simulates only the selected pending change using the shared budget engine",()=>{
 const rows=[pending,{...pending,id:"other",amount:5000}];
 const b=reviewChangeImpact(project,rows,"c",6500);
 expect(b.before.currentContract).toBe(10000);
 expect(b.ifApproved.currentContract).toBe(12000);
 expect(b.ifApproved.currentCostBudget).toBe(6900);
 expect(b.projectedProfitChange).toBe(1600);
 expect(rows[0]?.status).toBe("SENT");
});
it("does not guess unknown approved costs or double count approved changes",()=>{
 expect(reviewChangeImpact(project,[pending,{...pending,id:"old",status:"APPROVED",cost_impact:null}],"c",0).projectedProfitChange).toBeNull();
 expect(()=>reviewChangeImpact(project,[{...pending,status:"APPROVED"}],"c",0)).toThrow();
});
const trade:TradeRecord={id:"s",name:"Patio trade",status:"ACTIVE",trades:["Pavers"],service_area:"Bay Area",license_number:"recorded",license_expires:"2026-12-31",insurance_expires:"2026-12-08",coi_on_file:false,coi_expires:null,workers_comp_policy:null,workers_comp_expires:null};
it("reports recorded compliance gaps for the required date without promising availability",()=>{
 const r=tradeCandidates([trade,{...trade,id:"inactive",status:"INACTIVE"}],"pavers","2026-12-10","2026-12-03");
 expect(r.matchingRecords).toBe(1);
 expect(r.candidates[0]?.evidence).toEqual({license:"RECORDED_THROUGH_DATE",insurance:"EXPIRES_BEFORE_REQUIRED_DATE",coi:"NOT_RECORDED",workersComp:"NOT_RECORDED"});
});
