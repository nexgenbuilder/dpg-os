import {PDFDocument} from "pdf-lib";
import type {SupabaseClient} from "@supabase/supabase-js";
import type {Database} from "@/integrations/supabase/types";
import {withReleaseSchema} from "@/lib/release-schema";
import {matchesReceiptFormat,type ReceiptMime} from "./receipt-draft-source";
export async function validateReceiptDocument(bytes:Uint8Array,mime:ReceiptMime){
 if(!matchesReceiptFormat(bytes,mime))throw Error("Receipt format does not match its contents or exceeds 4 MB.");
 if(mime!=="application/pdf")return {pages:1};
 try{
  const pdf=await PDFDocument.load(bytes,{ignoreEncryption:false,throwOnInvalidObject:true,updateMetadata:false});
  const pages=pdf.getPageCount();
  if(pdf.isEncrypted||pages<1||pages>10)throw Error("Unsupported PDF");
  return {pages};
 }catch{throw Error("Choose a readable, unencrypted PDF containing one receipt or invoice, up to 10 pages.");}
}
export async function requirePdfRelease(db:SupabaseClient<Database>){
 if(process.env["DPG_RECEIPT_PDF_ENABLED"]!=="yes")throw Error("PDF processing is disabled pending acceptance. Use a receipt image.");
 const r=await withReleaseSchema(db).from("receipt_pdf_release").select("enabled").eq("singleton",true).single();
 if(r.error||r.data?.enabled!==true)throw Error("PDF processing is disabled pending acceptance.");
}
