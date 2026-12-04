import {expect,it} from "vitest";
import {buildConstructionBrief,constructionDate,type FieldProject,type FieldMaterial} from "./construction-brief";
const now=new Date("2026-12-04T02:00:00Z");
const p:FieldProject={id:"p",name:"Patio",project_code:"P-1",status:"ACTIVE",current_phase:"Paving",progress:35,target_completion:"2026-12-02",actual_completion:null,project_manager_id:null};
const m:FieldMaterial={id:"m",name:"Pavers",unit_code:"SQFT",responsibility:"DPG",quantity_required:100,quantity_allocated:60,quantity_consumed:20,unit_cost:10,is_archived:false,reconciled_to_id:null,scope_name:"Patio"};
it("uses Pacific dates, open work and current allocations",()=>{
 const t=(id:string,status:string,due_at:string|null,priority="LOW")=>({id,title:id,status,due_at,priority,assigned_to:null});
 const b=buildConstructionBrief(p,[t("late","IN_PROGRESS","2026-12-01T00:00:00Z"),t("cancel","CANCELLED","2026-12-01T00:00:00Z"),t("urgent","OPEN",null,"URGENT")],[{id:"milestone",name:"Install",due_date:"2026-12-02",completed_at:null,sort_order:1}],[m,{...m,id:"archived",is_archived:true},{...m,id:"reconciled",reconciled_to_id:"m"},{...m,id:"customer",responsibility:"CUSTOMER",unit_code:"EA",quantity_required:10,quantity_allocated:0,quantity_consumed:0}],[{id:"c",code:"CO-1",status:"SENT",cost_impact:100,revision:1},{id:"a",code:"CO-2",status:"APPROVED",cost_impact:null,revision:2}],now);
 expect(b).toMatchObject({localDate:"2026-12-03",targetPast:true,tasks:{open:2,overdue:1,unassigned:2},milestones:{overdue:1},materials:{active:2,needsAllocation:2,dpgNeedsAllocation:1,otherNeedsAllocation:1},changes:{pending:1,approvedMissingCost:1}});
 expect(b.tasks.attention.map(t=>t.id)).toEqual(["late","urgent"]);
 expect(b.materials.shortages[0]).toMatchObject({remaining:40,unit:"SQFT"});
});
it("does not report today's date or a completed job as past target",()=>{
 expect(constructionDate(now)).toBe("2026-12-03");
 const b=buildConstructionBrief({...p,target_completion:"2026-12-03"},[],[],[],[],now);
 expect(b.targetPast).toBe(false);expect(b.flags).toContain("NO_ACTIVE_MATERIAL_PLAN");
 expect(buildConstructionBrief({...p,status:"COMPLETE"},[],[],[],[],now).targetPast).toBe(false);
});
