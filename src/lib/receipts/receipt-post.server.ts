import type {SupabaseClient} from "@supabase/supabase-js";
import type {Database,Json} from "@/integrations/supabase/types";
import {receiptSchema,reviewReceipt,type ReceiptDraft} from "./receipt-review";
export const receiptBucket="expense-receipts";
type Input={id:string;mime:"image/jpeg"|"image/png"|"image/webp";base64:string;review:ReceiptDraft;projectId:string|null;category:string;duplicateAcknowledged:boolean};
async function digest(bytes:Uint8Array<ArrayBuffer>){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");}
export async function postReviewedReceipt(db:SupabaseClient<Database>,userId:string,input:Input){
 const [profile,permission]=await Promise.all([db.from("profiles").select("is_active").eq("id",userId).maybeSingle(),db.rpc("can_write",{_module:"finance"})]);
 if(profile.error||permission.error||profile.data?.is_active!==true||permission.data!==true)throw Error("Active finance permission required.");
 if(process.env["DPG_RECEIPT_POSTING_ENABLED"]!=="yes")throw Error("Receipt posting is not enabled. The draft remains available for review.");
 const review=receiptSchema.parse(input.review);
 if(!reviewReceipt(review).valid)throw Error("Resolve receipt review issues before posting.");
 const category=input.category.trim();if(!category||category.length>100)throw Error("Choose a valid expense category.");
 if(input.projectId!==null){const p=await db.from("projects").select("id").eq("id",input.projectId).maybeSingle();if(p.error||!p.data)throw Error("Selected project unavailable.");}
 let decoded:string;try{decoded=atob(input.base64);}catch{throw Error("Invalid original image.");}
 if(decoded.length<12||decoded.length>4*1024*1024)throw Error("Choose an original receipt image up to 4 MB.");
 const bytes=Uint8Array.from(decoded,c=>c.charCodeAt(0));
 const mime=input.mime;
 if(!(mime==="image/jpeg"&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255||mime==="image/png"&&[137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b)||mime==="image/webp"&&decoded.startsWith("RIFF")&&decoded.slice(8,12)==="WEBP"))throw Error("Invalid original image format.");
 const sha=await digest(bytes);
 const path=userId+"/"+input.id+"/"+sha+"."+(mime==="image/jpeg"?"jpg":mime==="image/png"?"png":"webp");
 // Check duplicate evidence before storage. Unique DB constraints handle races.
 const duplicate=await db.from("expense_receipts").select("expense_id").eq("sha256",sha).maybeSingle();
 if(duplicate.error)throw Error("Unable to check receipt records. Verify the receipt migration.");
 if(duplicate.data&&duplicate.data.expense_id!==input.id)throw Error("This original receipt is already posted.");
 const upload=await db.storage.from(receiptBucket).upload(path,bytes,{contentType:mime,upsert:false});
 if(upload.error){
   // A lost response or retry may leave the immutable original already uploaded.
   const existing=await db.storage.from(receiptBucket).download(path);
   if(existing.error||!existing.data||await digest(new Uint8Array(await existing.data.arrayBuffer()))!==sha)throw Error("Could not retain the original receipt. No new expense was posted.");
 }
 const saved=await db.rpc("post_reviewed_expense",{_id:input.id,_path:path,_sha256:sha,_review:review as unknown as Json,_project_id:input.projectId,_category:category,_duplicate_ack:input.duplicateAcknowledged});
 if(saved.error||saved.data!==input.id)throw Error(saved.error?.code==="23505"?"Receipt number or original image already exists, or this draft ID was used. Review existing expenses.":saved.error?.message??"Unable to confirm posting. Retry the unchanged draft.");
 return {expenseId:saved.data};
}
