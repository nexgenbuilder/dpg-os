import type {SupabaseClient} from "@supabase/supabase-js";
import type {Database} from "@/integrations/supabase/types";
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
 const draft=await db.from("expense_receipt_draft_queue").select("id,source_sha256,source_mime,source_size,revision,status").eq("id",input.id).eq("owner_id",userId).maybeSingle();
 if(draft.error||!draft.data||draft.data.status!=="draft"||draft.data.revision!==input.revision)throw Error("Draft changed or unavailable; reopen it.");
 const {bytes,source}=await decodeReceiptOriginal(db,input);
 if(!sameReceiptSource(source,{sha256:draft.data.source_sha256,mime:draft.data.source_mime as ReceiptMime,size:draft.data.source_size}))throw Error("Original does not match the saved draft.");
 const path=await retainOriginal(db,userId,input.id,bytes,source);
 const current=await db.from("expense_receipt_draft_queue").select("status,revision,original_retained").eq("id",input.id).eq("owner_id",userId).maybeSingle();
 if(current.error||current.data?.status!=="draft"||current.data.revision!==input.revision||current.data.original_retained!==true)throw Error("Original upload could not be confirmed for this revision; reopen the draft.");
 return {retained:true as const,path};
}
