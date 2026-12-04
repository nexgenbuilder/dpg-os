export const RECEIPT_IMAGE_TYPES=["image/jpeg","image/png","image/webp"] as const;
export type ReceiptSource={sha256:string;mime:(typeof RECEIPT_IMAGE_TYPES)[number];size:number};
export async function fingerprintReceipt(file:Blob):Promise<ReceiptSource>{
 const mime=RECEIPT_IMAGE_TYPES.find(t=>t===file.type);
 if(!mime||file.size<12||file.size>4*1024*1024)throw Error("Choose a JPEG, PNG or WebP original up to 4 MB.");
 const data=await file.arrayBuffer(),bytes=new Uint8Array(data);
 const jpg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 const png=[137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b);
 const webp=String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP";
 if(!(mime==="image/jpeg"&&jpg||mime==="image/png"&&png||mime==="image/webp"&&webp))throw Error("Image format does not match its contents.");
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),b=>b.toString(16).padStart(2,"0")).join("");
 return {sha256,mime,size:file.size};
}
export function sameReceiptSource(a:ReceiptSource,b:ReceiptSource){
 return a.sha256===b.sha256&&a.mime===b.mime&&a.size===b.size;
}
