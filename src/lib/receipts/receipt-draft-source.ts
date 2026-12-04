export const RECEIPT_IMAGE_TYPES=["image/jpeg","image/png","image/webp"] as const;
export const RECEIPT_DOCUMENT_TYPES=[...RECEIPT_IMAGE_TYPES,"application/pdf"] as const;
export type ReceiptMime=(typeof RECEIPT_DOCUMENT_TYPES)[number];
export type ReceiptSource={sha256:string;mime:ReceiptMime;size:number};
export function receiptExtension(mime:ReceiptMime){return mime==="image/jpeg"?"jpg":mime==="image/png"?"png":mime==="image/webp"?"webp":"pdf";}
export function matchesReceiptFormat(bytes:Uint8Array,mime:ReceiptMime){
 if(bytes.length<12||bytes.length>4*1024*1024)return false;
 const ascii=(start:number,end:number)=>String.fromCharCode(...bytes.slice(start,end));
 return mime==="image/jpeg"?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:mime==="image/png"?[137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b):mime==="image/webp"?ascii(0,4)==="RIFF"&&ascii(8,12)==="WEBP":mime==="application/pdf"&&/^%PDF-[12]\.[0-9](?:\r|\n)/.test(ascii(0,12));
}
export async function fingerprintReceipt(file:Blob):Promise<ReceiptSource>{
 const mime=RECEIPT_DOCUMENT_TYPES.find(t=>t===file.type);
 if(!mime||file.size<12||file.size>4*1024*1024)throw Error("Choose a JPEG, PNG, WebP or PDF original up to 4 MB.");
 const data=await file.arrayBuffer(),bytes=new Uint8Array(data);
 if(!matchesReceiptFormat(bytes,mime))throw Error("File format does not match its contents.");
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),b=>b.toString(16).padStart(2,"0")).join("");
 return {sha256,mime,size:file.size};
}
export function sameReceiptSource(a:ReceiptSource,b:ReceiptSource){
 return a.sha256===b.sha256&&a.mime===b.mime&&a.size===b.size;
}

/** Same content-addressed path for a saved original and its eventual expense. */
export function receiptOriginalPath(owner:string,id:string,source:ReceiptSource){
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
 if(!uuid.test(owner)||!uuid.test(id)||!(/^[0-9a-f]{64}$/).test(source.sha256)||!RECEIPT_DOCUMENT_TYPES.some(t=>t===source.mime)||!Number.isInteger(source.size)||source.size<12||source.size>4194304)throw Error("Invalid receipt original identity.");
 return owner+"/"+id+"/"+source.sha256+"."+receiptExtension(source.mime);
}
