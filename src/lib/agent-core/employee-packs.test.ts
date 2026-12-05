import {expect,it,vi} from "vitest";
import {allowedEmployeeOperations,recognizedRoles,hasEmployeeOperation} from "./employee-packs";
import {REHEARSAL_READ_NAMES,REHEARSAL_DRAFT_NAMES} from "./rehearsal-operations.server";
import {assertEmployeeOperation} from "./employee-pack-auth.server";
import {buildBusinessTools,buildVoiceProposalTools} from "../assistant/tools.server";
import {buildBusinessOperations} from "./operations.server";
import {summarizeMyWork} from "./my-work";
import type {BusinessOperationContext} from "./context.server";
const ctx=(roles:string[])=>({roles,userId:"employee"} as BusinessOperationContext);
it("explicitly restricts role capabilities and denies missing/unknown roles",()=>{
 expect(allowedEmployeeOperations(["field"])).toEqual(["my_communication_brief","my_work_summary"]);
 expect(allowedEmployeeOperations([])).toEqual([]);
 expect(allowedEmployeeOperations(["toString","admin","__proto__"])).toEqual([]);
 expect(recognizedRoles(["accounting","accounting"])).toEqual(["accounting"]);
 expect(hasEmployeeOperation(["accounting"],"review_estimate")).toBe(false);
 expect(hasEmployeeOperation(["estimator"],"business_snapshot")).toBe(false);
 expect(hasEmployeeOperation(["project_manager"],"update_media")).toBe(false);
 expect(hasEmployeeOperation(["sales_rep"],"update_record_status")).toBe(false);
 expect(hasEmployeeOperation(["field","accounting"],"project_financials")).toBe(true);
 expect(hasEmployeeOperation(["owner_admin"],"not_registered")).toBe(false);
 const rehearsal=new Set<string>([...REHEARSAL_READ_NAMES,...REHEARSAL_DRAFT_NAMES]);
 expect(new Set(allowedEmployeeOperations(["owner_admin"]).filter(n=>!rehearsal.has(n)))).toEqual(new Set(Object.keys(buildBusinessOperations(ctx(["owner_admin"])))));
 for(const name of rehearsal){expect(hasEmployeeOperation(["owner_admin"],name)).toBe(true);expect(hasEmployeeOperation(["estimator"],name)).toBe(false);expect(Object.hasOwn(buildBusinessOperations(ctx(["owner_admin"])),name)).toBe(false);}
});
it("filters actual SDK chat and voice definitions rather than only prompting",()=>{
 expect(Object.keys(buildBusinessTools(ctx(["field"]))).sort()).toEqual(["my_communication_brief","my_work_summary"]);
 expect(Object.keys(buildVoiceProposalTools(ctx(["field"]),undefined,vi.fn()))).toEqual([]);
 const estimator=buildBusinessTools(ctx(["estimator"]));
 expect(estimator["add_cost_line"]?.needsApproval).toBe(true);
 expect(estimator["business_snapshot"]).toBeUndefined();
 expect(Object.keys(buildBusinessTools(ctx([])))).toEqual([]);
});
it("rechecks active profile and current roles before operation execution",async()=>{
 const fake=(active:boolean,roles:string[],error:unknown=null)=>{
  const from=vi.fn((table:string)=>({select:()=>({eq:()=>table==="profiles"?{maybeSingle:async()=>({data:{is_active:active},error})}:Promise.resolve({data:roles.map(role=>({role})),error})})}));
  return {...ctx(["owner_admin"]),supabase:{from}} as unknown as BusinessOperationContext;
 };
 await expect(assertEmployeeOperation(fake(true,["owner_admin"]),"business_snapshot")).resolves.toBeUndefined();
 await expect(assertEmployeeOperation(fake(true,["field"]),"business_snapshot")).rejects.toThrow("changed");
 await expect(assertEmployeeOperation(fake(false,["owner_admin"]),"business_snapshot")).rejects.toThrow("verified");
 await expect(assertEmployeeOperation(fake(true,["owner_admin"],new Error("down")),"business_snapshot")).rejects.toThrow("verified");
 await expect(assertEmployeeOperation(ctx(["field"]),"business_snapshot")).rejects.toThrow("unavailable");
});
it("personal work excludes other employees and closed work",()=>{
 const task={id:"1",title:"Patio",assigned_to:"employee",status:"IN_PROGRESS",priority:"HIGH",due_at:"2026-12-01T10:00:00Z",related_type:"project",related_id:"p",related_label:"Patio"};
 const r=summarizeMyWork("employee",[task,{...task,id:"2",assigned_to:"other"},{...task,id:"3",status:"COMPLETED"},{...task,id:"4",due_at:null}],new Date("2026-12-03T00:00:00Z"));
 expect(r).toMatchObject({open:2,overdue:1,unscheduled:1});expect(r.attention.map(t=>t.id)).toEqual(["1","4"]);
});
