import {test} from "node:test";
import assert from "node:assert/strict";
import {validateBatchSelection,runReceiptBatch} from "./receipt-batch.ts";
test("batch rejects empty, oversized and excessive selections",()=>{
 assert.doesNotThrow(()=>validateBatchSelection(Array.from({length:10},()=>({size:4194304}))));
 for(const files of [[],Array.from({length:11},()=>({size:100})),[{size:4194305}],[{size:11}]])assert.throws(()=>validateBatchSelection(files));
});
test("sequential processing continues after one file fails",async()=>{
 const events:string[]=[];let active=0;
 await runReceiptBatch([1,2,3],async n=>{assert.equal(active++,0);await Promise.resolve();active--;if(n===2)throw Error("fixture");return n;},(n,e)=>events.push(n+":"+e.status),()=>false);
 assert.deepEqual(events,["1:uploading","1:completed","2:uploading","2:failed","3:uploading","3:completed"]);
});
test("stop prevents subsequent requests but lets the current file finish",async()=>{
 let stop=false;const calls:number[]=[];const events:string[]=[];
 await runReceiptBatch([1,2,3],async n=>{calls.push(n);stop=true;return n;},(n,e)=>events.push(n+":"+e.status),()=>stop);
 assert.deepEqual(calls,[1]);assert.deepEqual(events,["1:uploading","1:completed"]);
});
