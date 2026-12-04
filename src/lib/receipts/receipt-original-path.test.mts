import {test} from "node:test";
import assert from "node:assert/strict";
import {receiptOriginalPath,type ReceiptSource} from "./receipt-draft-source.ts";
const owner="00000000-0000-4000-8000-000000000001",id="00000000-0000-4000-8000-000000000002";
const original:ReceiptSource={sha256:"a".repeat(64),mime:"image/png",size:123};
test("draft and posting use exactly the same content-addressed original path",()=>{assert.equal(receiptOriginalPath(owner,id,original),owner+"/"+id+"/"+original.sha256+".png");assert.equal(receiptOriginalPath(owner,id,{...original,mime:"application/pdf"}).endsWith(".pdf"),true);});
test("rejects path traversal, bad digest and invalid source lengths",()=>{for(const o of ["../other",owner+"/",owner.toUpperCase()+"a"])assert.throws(()=>receiptOriginalPath(o,id,original));assert.throws(()=>receiptOriginalPath(owner,id,{...original,sha256:"../../other"}));assert.throws(()=>receiptOriginalPath(owner,id,{...original,size:4194305}));});
