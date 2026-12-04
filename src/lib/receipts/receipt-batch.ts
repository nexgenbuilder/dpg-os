export const MAX_RECEIPT_BATCH=10;
export const MAX_RECEIPT_BYTES=4*1024*1024;
export type BatchStatus="queued"|"needs_original"|"existing_draft"|"already_posted";
export type BatchResult={status:BatchStatus;draftId?:string};
export function validateBatchSelection(files:readonly {size:number}[]){
 if(!files.length||files.length>MAX_RECEIPT_BATCH)throw Error("Choose 1–10 separate receipt documents.");
 if(files.some(f=>!Number.isSafeInteger(f.size)||f.size<12||f.size>MAX_RECEIPT_BYTES))throw Error("Each original must be between 12 bytes and 4 MB.");
}
export async function runReceiptBatch<T,R>(items:readonly T[],process:(item:T)=>Promise<R>,notify:(item:T,event:{status:"uploading"}|{status:"completed";result:R}|{status:"failed";message:string})=>void,shouldStop:()=>boolean){
 for(const item of items){
  if(shouldStop())break;
  notify(item,{status:"uploading"});
  try{const result=await process(item);notify(item,{status:"completed",result});}
  catch{notify(item,{status:"failed",message:"Upload could not be confirmed. Retry this same item."});}
 }
}
