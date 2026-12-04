import {test} from "node:test";
import assert from "node:assert/strict";
import {draftStatus,summarizeDrafts,validReceiptActivityRange,type DraftSummary} from "./receipt-command-summary.ts";
const base:DraftSummary={id:"a",employee_id:"e",employee_name:"Fixture",employee_active:true,created_at:"2026-12-01",updated_at:"2026-12-01",original_retained:true,blank:false,review_issue:false,attribution_chosen:true,attempts:0};
test("exclusive queue states do not double-count missing originals or unresolved attribution",()=>{
 const rows=[{...base,original_retained:false,blank:true},{...base,id:"b",blank:true},{...base,id:"c",attribution_chosen:false,employee_active:false},{...base,id:"d"}];
 assert.deepEqual(summarizeDrafts(rows),{total:4,counts:{missing_original:1,awaiting_extraction:1,needs_review:1,awaiting_confirmation:1},attributionPending:1,inactiveOwners:1});
 assert.equal(draftStatus({...base,review_issue:true}),"needs_review");
});
test("duplicate draft identifiers fail closed",()=>assert.throws(()=>summarizeDrafts([base,base])));
test("activity range is limited to 31 valid UTC dates",()=>{assert.equal(validReceiptActivityRange("2026-12-01","2026-12-31"),true);for(const [a,b] of [["2026-02-30","2026-03-01"],["2026-12-01","2027-01-01"],["2026-12-02","2026-12-01"]])assert.equal(validReceiptActivityRange(a!,b!),false);});
