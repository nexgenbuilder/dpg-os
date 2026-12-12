import {describe,it,expect} from "vitest";
import {onboarding} from "./onboarding";
import {canSee,navGroups,ROLE_LABELS,type AppRole} from "../os-nav";
describe("role and actual grants guide onboarding",()=>{
 for(const role of Object.keys(ROLE_LABELS) as AppRole[]){
  it("covers visible pages and a permitted exercise for "+role,()=>{
   const guide=onboarding([role],[]);
   const paths=guide.pages.map(p=>p.path);
   expect(paths).toEqual(navGroups.flatMap(g=>g.items.filter(i=>canSee(i,[role])).map(i=>i.to)));
   expect(guide.pages.every(p=>p.summary&&p.tip)).toBe(true);
   expect(paths).toContain(guide.exercises[0]?.path);
   expect(guide.first_read).toBeNull();
  });
 }
 it("never infers agent capabilities from a page or a role",()=>{
   const tools=[{name:"my_work_summary",risk:"internal",module:"work"},{name:"test",risk:"approval",module:"work"}];
   const field=onboarding(["field"],tools);
   expect(field.pages.some(p=>p.path==="/os/financials")).toBe(false);
   expect(field.first_read).toBe("my_work_summary");
   expect(field.drafts).toEqual([]);
   expect(onboarding(["unknown"],tools).reads).toEqual([]);
 });
});
