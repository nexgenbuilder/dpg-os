import {test} from "node:test";
import assert from "node:assert/strict";
import {fingerprintReceipt,sameReceiptSource} from "./receipt-draft-source.ts";
const jpeg=(n:number,type="image/jpeg")=>new Blob([Uint8Array.from([255,216,255,1,2,3,4,5,6,7,8,n])],{type});
test("identical original bytes match, changed bytes do not",async()=>{
 const a=await fingerprintReceipt(jpeg(9));assert.match(a.sha256,/^[0-9a-f]{64}$/);assert.ok(sameReceiptSource(a,await fingerprintReceipt(jpeg(9))));assert.equal(sameReceiptSource(a,await fingerprintReceipt(jpeg(10))),false);
});
test("mismatched media type, unsupported file and too small source are rejected",async()=>{
 await assert.rejects(fingerprintReceipt(jpeg(9,"image/png")));await assert.rejects(fingerprintReceipt(jpeg(9,"application/pdf")));await assert.rejects(fingerprintReceipt(new Blob(["x"],{type:"image/jpeg"})));
});
test("source metadata mismatch is not accepted even with the same hash",async()=>{
 const a=await fingerprintReceipt(jpeg(9));assert.equal(sameReceiptSource(a,{...a,size:a.size+1}),false);assert.equal(sameReceiptSource(a,{...a,mime:"image/png"}),false);
});
