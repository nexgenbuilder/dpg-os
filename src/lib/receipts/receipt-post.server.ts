import {allocateReceipt,type LineAssignment} from "./receipt-allocation";
import {decodeReceiptOriginal,retainOriginal} from "./receipt-original.server";
import type {ReceiptMime} from "./receipt-draft-source";
export {receiptBucket} from "./receipt-original.server";
import type {SupabaseClient} from "@supabase/supabase-js";
import type {Database,Json} from "@/integrations/supabase/types";
import {withReleaseSchema} from "@/lib/release-schema";
import {receiptSchema,reviewReceipt,type ReceiptDraft} from "./receipt-review";
type Input={id:string;mime:ReceiptMime;base64:string;review:ReceiptDraft;projectId:string|null;category:string;duplicateAcknowledged:boolean;split?:undefined | {assignments:LineAssignment[];draftRevision:number}};
export async function postReviewedReceipt(db:SupabaseClient<Database>,userId:string,input:Input){
 const [profile,permission]=await Promise.all([db.from("profiles").select("is_active").eq("id",userId).maybeSingle(),db.rpc("can_write",{_module:"finance"})]);
 if(profile.error||permission.error||profile.data?.is_active!==true||permission.data!==true)throw Error("Active finance permission required.");
 if(process.env["DPG_RECEIPT_POSTING_ENABLED"]!=="yes")throw Error("Receipt posting is not enabled. The draft remains available for review.");
 const review=receiptSchema.parse(input.review);
 if(!reviewReceipt(review).valid)throw Error("Resolve receipt review issues before posting.");
 const category=input.category.trim();if(!category||category.length>100)throw Error("Choose a valid expense category.");
 if(input.projectId!==null){const p=await db.from("projects").select("id").eq("id",input.projectId).maybeSingle();if(p.error||!p.data)throw Error("Selected project unavailable.");}
 const rdb=withReleaseSchema(db);
 if(input.split){
  if(input.projectId!==null)throw Error("Split posting replaces whole-expense attribution.");
  allocateReceipt(review,input.split.assignments);
  const gate=await rdb.from("receipt_allocation_release").select("enabled").eq("singleton",true).single();
  if(gate.error||gate.data?.enabled!==true)throw Error("Split posting disabled pending reporting acceptance.");
 }
 const {bytes,source}=await decodeReceiptOriginal(db,input);
 const sha=source.sha256;
 // Check duplicate evidence before storage. Unique DB constraints handle races.
 const duplicate=await rdb.from("expense_receipts").select("expense_id").eq("sha256",sha).maybeSingle();
 if(duplicate.error)throw Error("Unable to check receipt records. Verify the receipt migration.");
 if(duplicate.data&&duplicate.data.expense_id!==input.id)throw Error("This original receipt is already posted.");
 const path=await retainOriginal(db,userId,input.id,bytes,source);
 const saved=input.split?await rdb.rpc("post_reviewed_split_expense",{_id:input.id,_path:path,_sha256:sha,_review:review as unknown as NonNullable<Json>,_category:category,_duplicate_ack:input.duplicateAcknowledged,_assignments:input.split.assignments as unknown as NonNullable<Json>,_draft_revision:input.split.draftRevision}):await rdb.rpc("post_reviewed_expense",{_id:input.id,_path:path,_sha256:sha,_review:review as unknown as NonNullable<Json>,_project_id:input.projectId,_category:category,_duplicate_ack:input.duplicateAcknowledged});
 if(saved.error||saved.data!==input.id)throw Error(saved.error?.code==="23505"?"Receipt number or original image already exists, or this draft ID was used. Review existing expenses.":saved.error?.message??"Unable to confirm posting. Retry the unchanged draft.");
 return {expenseId:saved.data};
}
