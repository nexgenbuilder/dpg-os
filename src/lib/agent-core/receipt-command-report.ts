import {z} from "zod";
import {draftStatus,summarizeDrafts,validReceiptActivityRange} from "../receipts/receipt-command-summary";
const count=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const person=z.object({employee_id:z.string().uuid(),employee_name:z.string(),employee_active:z.boolean()});
const draft=person.extend({id:z.string().uuid(),created_at:z.string(),updated_at:z.string(),original_retained:z.boolean(),blank:z.boolean(),review_issue:z.boolean(),attribution_chosen:z.boolean(),attempts:count}).strict();
const activity=person.extend({drafts_created:count,receipts_posted:count,attempts_reserved:count}).strict();
const snapshot=z.object({asOf:z.string(),drafts:z.array(draft).max(2000),activity:z.array(activity).max(2000),missingReceiptReferences:count}).strict();
export type ReceiptCommandInput={start_date:string;end_date:string;queue_offset:number;activity_offset:number};
export function buildReceiptCommandReport(input:ReceiptCommandInput,raw:unknown){
 if(!validReceiptActivityRange(input.start_date,input.end_date))throw Error("Choose 1–31 valid UTC activity dates.");
 for(const offset of [input.queue_offset,input.activity_offset])if(!Number.isSafeInteger(offset)||offset<0||offset>2000)throw Error("Invalid receipt oversight offset.");
 const data=snapshot.parse(raw);
 const summary=summarizeDrafts(data.drafts);
 if(new Set(data.activity.map(a=>a.employee_id)).size!==data.activity.length)throw Error("Duplicate receipt activity metadata.");
 const page=50;
 return {as_of:data.asOf,activity_range:{start_date:input.start_date,end_date:input.end_date,timezone:"UTC"},outstanding_queue_all_dates:true,
  summary,missing_receipt_references:data.missingReceiptReferences,
  queue:{total:summary.total,offset:input.queue_offset,next_offset:input.queue_offset+page<summary.total?input.queue_offset+page:null,records:data.drafts.slice(input.queue_offset,input.queue_offset+page).map(d=>({draft_id:d.id,employee_id:d.employee_id,employee_name:d.employee_name,employee_active:d.employee_active,created_at:d.created_at,updated_at:d.updated_at,status:draftStatus(d),attribution_chosen:d.attribution_chosen,attempts_reserved:d.attempts}))},
  activity:{total:data.activity.length,offset:input.activity_offset,next_offset:input.activity_offset+page<data.activity.length?input.activity_offset+page:null,records:data.activity.slice(input.activity_offset,input.activity_offset+page)},
  limitations:["Queue spans all dates; activity and missing receipt references use the requested UTC range.","Pending drafts are not expenses. Review flags are preliminary, not posting approval.","Original presence is storage metadata, not a verified download.","Recognition reservations are not completed scans or charges.","A missing receipt reference does not establish that a receipt is required.","No private receipt files, draft content, recognition calls, posting or payments."]};
}
