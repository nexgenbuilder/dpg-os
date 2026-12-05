import type {BatchResult} from "./receipt-batch";
import {blankReceiptDraft} from "./receipt-review";
import type {Json} from "@/integrations/supabase/types";
import type {SupabaseClient} from "@supabase/supabase-js";
import type {Database} from "@/integrations/supabase/types";
import {withReleaseSchema} from "@/lib/release-schema";
import {fingerprintReceipt,sameReceiptSource,receiptOriginalPath,type ReceiptMime,type ReceiptSource} from "./receipt-draft-source";
import {requirePdfRelease,validateReceiptDocument} from "./receipt-document.server";
export const receiptBucket="expense-receipts";
type OriginalInput={id:string;mime:ReceiptMime;base64:string};
export async function decodeReceiptOriginal(db:SupabaseClient<Database>,input:OriginalInput){
 let decoded:string;try{decoded=atob(input.base64);}catch{throw Error("Invalid original receipt.");}
 if(decoded.length<12||decoded.length>4194304)throw Error("Choose an original receipt document up to 4 MB.");
 const bytes=Uint8Array.from(decoded,c=>c.charCodeAt(0));
 if(input.mime==="application/pdf")await requirePdfRelease(db);
 await validateReceiptDocument(bytes,input.mime);
 const source=await fingerprintReceipt(new Blob([bytes],{type:input.mime}));
 return {bytes,source};
}
/** Immutable upload; a retry can reuse only the exact original bytes. */
export async function retainOriginal(db:SupabaseClient<Database>,owner:string,id:string,bytes:Uint8Array<ArrayBuffer>,source:ReceiptSource){
 const path=receiptOriginalPath(owner,id,source);
 const upload=await db.storage.from(receiptBucket).upload(path,bytes,{contentType:source.mime,upsert:false});
 if(upload.error){
  const existing=await db.storage.from(receiptBucket).download(path);
  if(existing.error||!existing.data)throw Error("Could not retain the original receipt.");
  const actual=await fingerprintReceipt(new Blob([existing.data],{type:source.mime}));
  if(!sameReceiptSource(source,actual))throw Error("Stored original does not match the receipt.");
 }
 return path;
}
export async function retainSavedDraftOriginal(db:SupabaseClient<Database>,userId:string,input:OriginalInput&{revision:number}){
 const [profile,permission]=await Promise.all([db.from("profiles").select("is_active").eq("id",userId).maybeSingle(),db.rpc("can_write",{_module:"finance"})]);
 if(profile.error||permission.error||profile.data?.is_active!==true||permission.data!==true)throw Error("Active finance permission required.");
 const rdb=withReleaseSchema(db);
 const draft=await rdb.from("expense_receipt_draft_queue").select("id,source_sha256,source_mime,source_size,revision,status").eq("id",input.id).eq("owner_id",userId).maybeSingle();
 if(draft.error||!draft.data||draft.data.status!=="draft"||draft.data.revision!==input.revision)throw Error("Draft changed or unavailable; reopen it.");
 const {bytes,source}=await decodeReceiptOriginal(db,input);
 if(!sameReceiptSource(source,{sha256:draft.data.source_sha256,mime:draft.data.source_mime as ReceiptMime,size:draft.data.source_size}))throw Error("Original does not match the saved draft.");
 const path=await retainOriginal(db,userId,input.id,bytes,source);
 const current=await rdb.from("expense_receipt_draft_queue").select("status,revision,original_retained").eq("id",input.id).eq("owner_id",userId).maybeSingle();
 if(current.error||current.data?.status!=="draft"||current.data.revision!==input.revision||current.data.original_retained!==true)throw Error("Original upload could not be confirmed for this revision; reopen the draft.");
 return {retained:true as const,path};
}

/** Single-file reservation. Stable client ID makes retries safe even when the
 * first response was lost. Never replace another draft's reviewed fields. */
export async function queueReceiptOriginal(db:SupabaseClient<Database>,userId:string,input:OriginalInput):Promise<BatchResult>{
 const [profile,permission]=await Promise.all([db.from("profiles").select("is_active").eq("id",userId).maybeSingle(),db.rpc("can_write",{_module:"finance"})]);
 if(profile.error||permission.error||profile.data?.is_active!==true||permission.data!==true)throw Error("Active finance permission required.");
 const {bytes,source}=await decodeReceiptOriginal(db,input);
 const rdb=withReleaseSchema(db);
 const posted=await rdb.from("expense_receipts").select("expense_id").eq("sha256",source.sha256).maybeSingle();
 if(posted.error)throw Error("Unable to check existing receipts.");
 if(posted.data)return {status:"already_posted"};
 const getOwn=()=>rdb.from("expense_receipt_draft_queue").select("id,source_sha256,source_mime,source_size,revision,status").eq("id",input.id).eq("owner_id",userId).maybeSingle();
 let own=await getOwn();
 if(own.error)throw Error("Unable to check saved drafts.");
 if(!own.data){
  const match=await rdb.from("expense_receipt_draft_queue").select("id").eq("owner_id",userId).eq("source_sha256",source.sha256).eq("status","draft").order("id").limit(1).maybeSingle();
  if(match.error)throw Error("Unable to check duplicate drafts.");
  if(match.data)return {status:"existing_draft",draftId:match.data.id};
  // Use insert only, never upsert a previously reviewed draft.
  const inserted=await rdb.from("expense_receipt_drafts").insert({id:input.id,source_sha256:source.sha256,source_mime:source.mime,source_size:source.size,review:blankReceiptDraft() as unknown as NonNullable<Json>,project_id:null,attribution_chosen:false,category:""}).select("id").single();
  // Whether the response succeeded or was lost, check the exact reserved ID.
  own=await getOwn();
  if(own.error||!own.data)throw Error(inserted.error?"Draft could not be reserved. Retry or check the saved queue.":"Draft reservation could not be verified.");
 }
 const row=own.data;
 if(row.status==="posted")return {status:"already_posted"};
 if(row.status!=="draft"||!sameReceiptSource(source,{sha256:row.source_sha256,mime:row.source_mime as ReceiptMime,size:row.source_size}))throw Error("Draft identity changed or is archived.");
 try{
  await retainOriginal(db,userId,row.id,bytes,source);
  const current=await rdb.from("expense_receipt_draft_queue").select("status,original_retained").eq("id",row.id).eq("owner_id",userId).maybeSingle();
  if(current.error||!current.data)throw Error("Unable to verify retained original.");
  if(current.data.status==="posted")return {status:"already_posted"};
  if(current.data.status!=="draft"||current.data.original_retained!==true)throw Error("Draft no longer available.");
  return {status:"queued",draftId:row.id};
 }catch{
  // Metadata already exists. Do not imply that storage succeeded.
  return {status:"needs_original",draftId:row.id};
 }
}
