export const MAX_RECOGNITION_BATCH=10;
export const RECOGNITION_ATTEMPTS_PER_DAY=20;
export const RECOGNITION_ATTEMPTS_PER_DRAFT=3;
export const RECOGNITION_RETRY_DELAY_MS=180000;
const blank={"vendor":null,"date":null,"receiptNumber":null,"currency":null,"items":[{"description":"","sku":null,"quantity":null,"unit":null,"unitPrice":null,"lineTotal":null}],"subtotal":null,"tax":null,"discount":null,"otherCharges":null,"total":null,"warnings":[]};
function equalJson(a:unknown,b:unknown):boolean{
 if(a===b)return true;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equalJson(v,b[i]));
 if(!a||!b||typeof a!=="object"||typeof b!=="object")return false;
 const left=a as Record<string,unknown>,right=b as Record<string,unknown>,keys=Object.keys(left);
 return keys.length===Object.keys(right).length&&keys.every(k=>Object.hasOwn(right,k)&&equalJson(left[k],right[k]));
}
export function isBlankReceiptReview(review:unknown){return equalJson(review,blank);}
export function canSelectRecognition(row:{id:string;revision:number;status:string;original_retained:boolean;review:unknown},currentId:string){
 return row.id!==currentId&&row.status==="draft"&&row.original_retained&&Number.isSafeInteger(row.revision)&&row.revision>0&&isBlankReceiptReview(row.review);
}
export function validateRecognitionSelection(ids:readonly string[]){
 if(!ids.length||ids.length>MAX_RECOGNITION_BATCH||new Set(ids).size!==ids.length)throw Error("Choose 1–10 distinct receipts.");
}
export async function processRecognitionBatch<T,R>(items:readonly T[],process:(item:T)=>Promise<R>,notify:(item:T,event:{status:"processing"}|{status:"completed";result:R}|{status:"failed"})=>void,shouldStop:()=>boolean){
 for(const item of items){
  if(shouldStop())break;
  notify(item,{status:"processing"});
  try{notify(item,{status:"completed",result:await process(item)});}catch{notify(item,{status:"failed"});}
 }
}
