// Executable acceptance examples for a future inbox adapter. No real credentials or side effects.
import test from "node:test";
import assert from "node:assert/strict";
import { authorizeTurn } from "../../src/lib/agent-core/ask-routing.ts";

const request = { tenant:"demo", requester:"field-1", thread:"t1", connection:"desk", revision:1,
  audience:"company", expires:200, tools:["materials","payroll"], record:"p1" };
const worker = { tenant:"demo", connection:"desk", revision:1, audience:"company", owner:null,
  active:true, tools:["materials","payroll"] };
const employee = { tenant:"demo", id:"field-1", active:true, tools:["materials"], thread:"t1", record:"p1" };
const check=(req={},agent={},person={})=>authorizeTurn({...request,...req},{...worker,...agent},{...employee,...person},100);
test("company responder inherits only currently authorized request tools",()=>{
 assert.deepEqual(check(),["materials"]);
 assert.deepEqual(check({}, {}, {tools:[]}),[]);
 assert.deepEqual(check({tools:[]}),[]);
 assert.deepEqual(check({}, {tools:[]}),[]);
});
test("no personal-key fallback, cross-thread delivery or stale assignment",()=>{
 for(const change of [{tenant:"other"},{requester:"other"},{thread:"t2"},{record:"p2"},{connection:"other"},{revision:2},{expires:100}])
  assert.equal(check(change),null);
 assert.equal(check({}, {owner:"dave"}),null);
 assert.equal(check({}, {active:false}),null);
 assert.equal(check({}, {}, {active:false}),null);
 assert.equal(check({}, {audience:"personal",owner:"field-1"}),null);
});
test("personal agent cannot answer another employee's request",()=>{
 const personal={audience:"personal",connection:"personal-1"};
 assert.deepEqual(check(personal,{...personal,owner:"field-1"}),["materials"]);
 assert.equal(check(personal,{...personal,owner:"someone-else"}),null);
});
