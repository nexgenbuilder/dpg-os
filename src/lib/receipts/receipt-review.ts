import {z} from "zod";
const text=z.string().max(500);
const money=z.string().regex(/^-?\d{1,9}(\.\d{1,2})?$/).nullable();
export const receiptItemSchema=z.object({description:text,sku:text.nullable(),quantity:z.string().regex(/^\d{1,9}(\.\d{1,6})?$/).nullable(),unit:text.nullable(),unitPrice:money,lineTotal:money}).strict();
export const receiptSchema=z.object({vendor:text.nullable(),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),receiptNumber:text.nullable(),currency:z.string().regex(/^[A-Z]{3}$/).nullable(),items:z.array(receiptItemSchema).max(200),subtotal:money,tax:money,discount:money,otherCharges:money,total:money,warnings:z.array(text).max(30)}).strict();
export type ReceiptDraft=z.infer<typeof receiptSchema>;
export type ReceiptItem=z.infer<typeof receiptItemSchema>;
export const emptyReceiptItem=():ReceiptItem=>({description:"",sku:null,quantity:null,unit:null,unitPrice:null,lineTotal:null});
export const blankReceiptDraft=():ReceiptDraft=>({vendor:null,date:null,receiptNumber:null,currency:null,items:[emptyReceiptItem()],subtotal:null,tax:null,discount:null,otherCharges:null,total:null,warnings:[]});
export function parseReceiptResponse(raw:string):ReceiptDraft{
 if(raw.length>180000)throw Error("Receipt response exceeded review limits.");
 const cleaned=raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,"").replace(/\s*\x60\x60\x60$/,"");
 return receiptSchema.parse(JSON.parse(cleaned));
}
export function reviewReceipt(draft:ReceiptDraft){
 const parsed=receiptSchema.safeParse(draft);
 if(!parsed.success)return {valid:false,itemSubtotal:null,expectedTotal:null,difference:null,issues:["Check numeric formats, dates and item fields."]};
 const toCents=(s:string)=>Math.round(Number(s)*100);
 const lines=draft.items.every(i=>i.description.trim()&&i.lineTotal!==null)&&draft.items.length>0;
 const subtotal=lines?draft.items.reduce((sum,i)=>sum+toCents(i.lineTotal!),0):null;
 const issues:string[]=[];
 if(!draft.vendor?.trim())issues.push("Vendor is not recorded.");
 if(!draft.date||!Number.isFinite(Date.parse(draft.date+"T00:00:00Z"))||new Date(draft.date+"T00:00:00Z").toISOString().slice(0,10)!==draft.date)issues.push("Confirm the receipt date.");
 if(draft.currency!=="USD")issues.push("Confirm USD currency; other currencies cannot be posted without conversion review.");
 if(!lines)issues.push("Confirm every item description and printed line amount.");
 if(draft.total===null||Number(draft.total)<=0)issues.push("Confirm a positive receipt total.");
 if(subtotal!==null&&draft.subtotal!==null&&subtotal!==toCents(draft.subtotal))issues.push("Item totals do not match the printed subtotal.");
 const expected=subtotal===null||draft.tax===null||draft.discount===null||draft.otherCharges===null?null:subtotal+toCents(draft.tax)-toCents(draft.discount)+toCents(draft.otherCharges);
 if(draft.discount!==null&&Number(draft.discount)<0)issues.push("Enter receipt-level discount as a positive deduction.");
 if(expected===null)issues.push("Confirm tax, receipt-level discount and other charges; enter zero if absent.");
 const difference=expected===null||draft.total===null?null:toCents(draft.total)-expected;
 if(difference!==null&&difference!==0)issues.push("Reviewed amounts do not reconcile with the printed total.");
 return {valid:issues.length===0,itemSubtotal:subtotal===null?null:subtotal/100,expectedTotal:expected===null?null:expected/100,difference:difference===null?null:difference/100,issues};
}
