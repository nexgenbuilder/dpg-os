import {test} from "node:test";
import assert from "node:assert/strict";
import {isBlankReceiptReview,canSelectRecognition,validateRecognitionSelection,processRecognitionBatch} from "./receipt-recognition-policy.ts";
const blank={"vendor":null,"date":null,"receiptNumber":null,"currency":null,"items":[{"description":"","sku":null,"quantity":null,"unit":null,"unitPrice":null,"lineTotal":null}],"subtotal":null,"tax":null,"discount":null,"otherCharges":null,"total":null,"warnings":[]};
test("only exact blank reviews qualify, including JSON key reordering",()=>{
 assert.equal(isBlankReceiptReview(Object.fromEntries(Object.entries(blank).reverse())),true);
 for(const value of [{...blank,vendor:"Reviewed"},{...blank,items:[]},{...blank,warnings:["Warning"]},{...blank,extra:1},null])assert.equal(isBlankReceiptReview(value),false);
 const row={id:"a",revision:1,status:"draft",original_retained:true,review:blank};
 assert.equal(canSelectRecognition(row,"b"),true);assert.equal(canSelectRecognition(row,"a"),false);assert.equal(canSelectRecognition({...row,original_retained:false},"b"),false);
});
test("bounded distinct selection",()=>{validateRecognitionSelection(["a","b"]);for(const ids of [[],["a","a"],Array.from({length:11},(_,i)=>String(i))])assert.throws(()=>validateRecognitionSelection(ids));});
test("one request at a time, failures isolated, stop before next receipt",async()=>{
 const events:string[]=[];let active=0,stop=false;
 await processRecognitionBatch([1,2,3,4],async n=>{assert.equal(active++,0);await Promise.resolve();active--;if(n===2)throw Error("fixture");if(n===3)stop=true;return n;},(n,e)=>events.push(n+":"+e.status),()=>stop);
 assert.deepEqual(events,["1:processing","1:completed","2:processing","2:failed","3:processing","3:completed"]);
});
