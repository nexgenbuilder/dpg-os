import {expect,it} from "vitest";
import {validateFieldReport,fieldReportFromMetadata,summarizeFieldReports,validateHandoff} from "./field-reports";
const now=new Date("2026-12-04T02:00:00Z");
const input={reportDate:"2026-12-03",workPerformed:"Installed pavers",blockers:"Awaiting inspection",nextSteps:"Confirm inspection",observedProgress:"45"};
it("validates observed progress and Pacific report dates without changing a project",()=>{
  expect(validateFieldReport(input,now)).toMatchObject({observedProgress:45});
  expect(()=>validateFieldReport({...input,reportDate:"2026-12-04"},now)).toThrow();
  expect(()=>validateFieldReport({...input,observedProgress:"101"},now)).toThrow();
  expect(validateFieldReport({...input,observedProgress:""},now).observedProgress).toBeNull();
});
it("rejects malformed stored metadata and preserves recorded attribution",()=>{
  const report={version:1,...validateFieldReport(input,now)};
  expect(fieldReportFromMetadata({...report,observedProgress:"45"})).toBeNull();
  const result=summarizeFieldReports([{id:"r",actor_id:"u",created_at:now.toISOString(),metadata:report},{id:"bad",actor_id:null,created_at:now.toISOString(),metadata:{}}],[{id:"u",full_name:"Supervisor",is_active:false}]);
  expect(result).toMatchObject({recordedReports:1,invalidRecords:1,reports:[{recordedAuthor:"Supervisor",authorActive:false,observedProgress:45}]});
});
it("requires an explicit assignee and future zoned deadline",()=>{
  const h={title:"Confirm inspection",description:"Call office",assignedTo:"00000000-0000-4000-8000-000000000001",priority:"HIGH",dueAt:"2026-12-04T10:00:00-08:00"};
  expect(validateHandoff(h,now).dueAt).toBe("2026-12-04T18:00:00.000Z");
  expect(()=>validateHandoff({...h,assignedTo:""},now)).toThrow();
  expect(()=>validateHandoff({...h,dueAt:"2026-12-04T10:00:00"},now)).toThrow();
  expect(()=>validateHandoff({...h,dueAt:"2026-12-03T10:00:00Z"},now)).toThrow();
});
