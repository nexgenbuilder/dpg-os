import {PDFDocument} from "pdf-lib";
import {expect,it} from "vitest";
import {validateReceiptDocument} from "./receipt-document.server";
it("accepts a readable multipage PDF within the limit",async()=>{
 const d=await PDFDocument.create();d.addPage();d.addPage();
 expect(await validateReceiptDocument(await d.save(),"application/pdf")).toEqual({pages:2});
});
it("rejects malformed PDFs and documents above ten pages",async()=>{
 await expect(validateReceiptDocument(new TextEncoder().encode("%PDF-1.7\nnot a valid file"),"application/pdf")).rejects.toThrow();
 const d=await PDFDocument.create();for(let i=0;i<11;i++)d.addPage();
 await expect(validateReceiptDocument(await d.save(),"application/pdf")).rejects.toThrow();
});
