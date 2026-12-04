import {expect,it} from "vitest";
import {parseReceiptResponse,reviewReceipt,type ReceiptDraft} from "./receipt-review";
const draft:ReceiptDraft={vendor:"Supply Co",date:"2026-12-03",receiptNumber:"R1",currency:"USD",items:[{description:"Paver",sku:"A",quantity:"2",unit:"EA",unitPrice:"10.50",lineTotal:"21.00"},{description:"Paver",sku:"A",quantity:"1",unit:"EA",unitPrice:"10.50",lineTotal:"10.50"},{description:"Return",sku:"B",quantity:"1",unit:"EA",unitPrice:"5.00",lineTotal:"-5.00"}],subtotal:"26.50",tax:"2.50",discount:"1.00",otherCharges:"0",total:"28.00",warnings:[]};
it("preserves repeated items, returns and exact receipt-level reconciliation",()=>{
 const parsed=parseReceiptResponse(JSON.stringify(draft));
 expect(parsed.items).toHaveLength(3);
 expect(reviewReceipt(parsed)).toEqual({valid:true,itemSubtotal:26.5,expectedTotal:28,difference:0,issues:[]});
});
it("does not silently treat unreadable amounts as zero",()=>{
 expect(reviewReceipt({...draft,tax:null}).valid).toBe(false);
 expect(reviewReceipt({...draft,items:[{...draft.items[0]!,lineTotal:null}]}).itemSubtotal).toBeNull();
 expect(reviewReceipt({...draft,total:"27.99"}).difference).toBe(-0.01);
});
it("rejects invalid dates, unsupported currency and non-numeric money",()=>{
 expect(reviewReceipt({...draft,date:"2026-02-30"}).valid).toBe(false);
 expect(reviewReceipt({...draft,currency:"MXN"}).valid).toBe(false);
 expect(()=>parseReceiptResponse(JSON.stringify({...draft,total:"$28"}))).toThrow();
});
