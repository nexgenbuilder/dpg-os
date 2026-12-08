import {describe,it,expect} from "vitest";
import {buildReceiptCommandReport} from "./receipt-command-report";
const input={start_date:"2026-12-01",end_date:"2026-12-07",queue_offset:0,activity_offset:0};
const person={employee_id:"11111111-1111-4111-8111-111111111111",employee_name:"Fixture",employee_active:true};
const base={...person,id:"22222222-2222-4222-8222-222222222222",created_at:"2026-11-01",updated_at:"2026-12-01",original_retained:true,blank:false,review_issue:false,attribution_chosen:true,attempts:0};
const source={asOf:"2026-12-07T00:00:00Z",drafts:[base],activity:[{...person,drafts_created:1,receipts_posted:0,attempts_reserved:1}],missingReceiptReferences:2};
describe("Receipt command report",()=>{
 it("keeps queue totals and activity independent of page offsets and prioritizes missing originals",()=>{
  const drafts=Array.from({length:51},(_,i)=>({...base,id:"22222222-2222-4222-8222-"+String(i).padStart(12,"0"),original_retained:i!==0,blank:i===0}));
  const r=buildReceiptCommandReport(input,{...source,drafts});
  expect(r.summary).toMatchObject({total:51,counts:{missing_original:1,awaiting_confirmation:50}});
  expect(r.queue.records).toHaveLength(50);expect(r.queue.next_offset).toBe(50);
  expect(r.queue.records[0]?.status).toBe("missing_original");
  const next=buildReceiptCommandReport({...input,queue_offset:50},{...source,drafts});
  expect(next.summary.total).toBe(51);expect(next.queue.records).toHaveLength(1);expect(next.queue.next_offset).toBeNull();
  expect(next.activity.records).toEqual(r.activity.records);
 });
 it("rejects duplicate draft and employee activity IDs, private extra fields and invalid ranges",()=>{
  for(const raw of [{...source,drafts:[base,base]},{...source,activity:[source.activity[0],source.activity[0]]},{...source,drafts:[{...base,review:{vendor:"private"}}]},{...source,drafts:[{...base,attempts:-1}]}])expect(()=>buildReceiptCommandReport(input,raw)).toThrow();
  expect(()=>buildReceiptCommandReport({...input,end_date:"2027-01-01"},source)).toThrow();
 });
});
