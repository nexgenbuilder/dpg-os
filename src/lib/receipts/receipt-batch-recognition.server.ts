import type {SupabaseClient} from "@supabase/supabase-js";
import type {Database,Json} from "@/integrations/supabase/types";
import {withReleaseSchema} from "@/lib/release-schema";
import {fingerprintReceipt,sameReceiptSource,receiptOriginalPath,type ReceiptSource,type ReceiptMime} from "./receipt-draft-source";
import {validateReceiptDocument,requirePdfRelease} from "./receipt-document.server";
import {extractReceipt} from "./receipt-intake.server";
import {isBlankReceiptReview} from "./receipt-recognition-policy";
import {reviewReceipt} from "./receipt-review";
type Input={id:string;revision:number};
export type RecognitionResult={status:"ready"|"needs_review"|"not_saved";attemptId:string};
async function authorize(db:SupabaseClient<Database>,userId:string){
 if(process.env["DPG_RECEIPT_BATCH_AI_ENABLED"]!=="yes"||process.env["DPG_RECEIPT_AI_ENABLED"]!=="yes")throw Error("Batch recognition disabled pending acceptance.");
 const rdb=withReleaseSchema(db);
 const [profile,permission,release]=await Promise.all([db.from("profiles").select("is_active").eq("id",userId).maybeSingle(),db.rpc("can_write",{_module:"finance"}),rdb.from("receipt_batch_recognition_release").select("enabled").eq("singleton",true).single()]);
 if(profile.error||permission.error||release.error||profile.data?.is_active!==true||permission.data!==true||release.data?.enabled!==true)throw Error("Batch recognition unavailable.");
}
export async function recognizeSavedReceipt(db:SupabaseClient<Database>,userId:string,input:Input):Promise<RecognitionResult>{
 await authorize(db,userId);
 const rdb=withReleaseSchema(db);
 const lookup=()=>rdb.from("expense_receipt_draft_queue").select("*").eq("id",input.id).eq("owner_id",userId).maybeSingle();
 const found=await lookup(),d=found.data;
 if(found.error||!d||d.status!=="draft"||d.revision!==input.revision||!d.original_retained||!isBlankReceiptReview(d.review))throw Error("Draft changed or is not an unreviewed retained receipt.");
 const source:ReceiptSource={sha256:d.source_sha256,mime:d.source_mime as ReceiptMime,size:d.source_size};
 if(source.mime==="application/pdf")await requirePdfRelease(db);
 const path=receiptOriginalPath(userId,d.id,source),download=await db.storage.from("expense-receipts").download(path);
 if(download.error||!download.data)throw Error("Original unavailable.");
 const original=new Blob([download.data],{type:source.mime});
 if(!sameReceiptSource(source,await fingerprintReceipt(original)))throw Error("Stored original does not match the saved draft.");
 const bytes=new Uint8Array(await original.arrayBuffer());
 await validateReceiptDocument(bytes,source.mime);
 let binary="";for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
 const base64=btoa(binary);
 // Only a successful fresh insert may invoke the provider. A lost reservation
 // response consumes an attempt but never triggers a second call automatically.
 const reservation=await rdb.from("receipt_recognition_attempts").insert({draft_id:d.id,draft_revision:d.revision}).select("id").single();
 if(reservation.error||!reservation.data)throw Error("Recognition reservation unavailable. Check limits or retry later.");
 const attemptId=reservation.data.id;
 await authorize(db,userId);
 const current=await lookup();
 if(current.error||!current.data||current.data.status!=="draft"||current.data.revision!==d.revision||!isBlankReceiptReview(current.data.review))return {status:"not_saved",attemptId};
 const extracted=await extractReceipt(db,userId,{mime:source.mime,base64});
 // Never overwrite a concurrently reviewed or archived draft; don't post.
 const saved=await rdb.from("expense_receipt_drafts").update({review:extracted as unknown as NonNullable<Json>,revision:d.revision+1}).eq("id",d.id).eq("owner_id",userId).eq("revision",d.revision).eq("archived",false).select("id").maybeSingle();
 if(saved.error||!saved.data)return {status:"not_saved",attemptId};
 return {status:reviewReceipt(extracted).valid&&extracted.warnings.length===0?"ready":"needs_review",attemptId};
}
