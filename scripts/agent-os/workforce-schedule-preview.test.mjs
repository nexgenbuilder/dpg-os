import {test} from "node:test";
import assert from "node:assert/strict";
import {normalizeScheduleSelection,previewWorkforceSchedule} from "../../src/lib/agent-core/workforce-schedule-preview.ts";
const a="11111111-1111-4111-8111-111111111111",b="22222222-2222-4222-8222-222222222222",p="33333333-3333-4333-8333-333333333333";
const input={employee_ids:[b,a],dates:["2026-12-09","2026-12-07"],project_id:p,minutes:480};
const source={as_of_date:"2026-12-05",generated_at:"2026-12-06T01:00:00Z",employees:[{id:a,name:"A",is_active:true,hourly_rate_cents:2500,burden_bps:2000},{id:b,name:"B",is_active:true,hourly_rate_cents:3000,burden_bps:1000}],project:{id:p,name:"Patio"},existing_days:[],closed_dates:[]};
const run=(changes={},selection=input)=>previewWorkforceSchedule(selection,{...source,...changes});
test("four assignments reconcile to the shared cost engine and remain unsaved",()=>{
 const r=run();assert.equal(r.status,"preview");assert.equal(r.requested_assignments,4);assert.deepEqual(r.totals,{scheduled_minutes:1920,planned_loaded_cost_cents:100800});assert.equal(r.employees.reduce((n,e)=>n+e.planned_loaded_cost_cents,0),r.totals.planned_loaded_cost_cents);assert.equal(r.saved,false);assert.equal(r.approved,false);assert.ok(r.review_plan);const {review_plan,...summary}=r;assert.ok(!JSON.stringify(summary).includes("hourly_rate_cents"));assert.equal(review_plan.rates.length,2);
});
test("pending, confirmed, and cancelled workdays all block a new batch",()=>{
 for(const state of ["pending","confirmed","cancelled"]){const r=run({existing_days:[{id:p,employee_id:a,work_date:"2026-12-07",revision:1,state}]});assert.equal(r.status,"blocked");assert.equal(r.totals,null);assert.equal(r.blockers[0].state,state);}
});
test("closed dates, absent employees, inactive roster and missing project block",()=>{
 const r=run({employees:[{...source.employees[0],is_active:false}],closed_dates:["2026-12-09"],project:null});assert.deepEqual(new Set(r.blockers.map(b=>b.code)),new Set(["inactive_employee","employee_unavailable","closed_period","project_unavailable"]));assert.equal(r.totals,null);
});
test("past dates are flagged using the business date; overhead is allowed",()=>{
 assert.equal(run({as_of_date:"2026-12-08"}).blockers[0].code,"past_date_requires_manual_review");assert.equal(run({project:null},{...input,project_id:null}).project_name,"Company / overhead");
});
test("rejects invalid selections and unexpected or duplicate snapshot cells",()=>{
 for(const bad of [{employee_ids:[a,a]},{dates:["2026-02-30"]},{dates:["2026-12-07","2026-12-14"]},{minutes:1441},{minutes:1.1},{project_id:"invalid"}])assert.throws(()=>normalizeScheduleSelection({...input,...bad}));
 const cell={id:p,employee_id:a,work_date:"2026-12-07",revision:0,state:"pending"};assert.throws(()=>run({existing_days:[cell,cell]}));assert.throws(()=>run({closed_dates:["2026-12-08"]}));assert.throws(()=>run({employees:[{...source.employees[0],hourly_rate_cents:-1}]}));
});
test("one hundred employees and seven days preserve exact assignment count",()=>{
 const employees=Array.from({length:100},(_,i)=>({...source.employees[0],id:`00000000-0000-4000-8000-${String(i).padStart(12,"0")}`}));const r=run({employees},{...input,employee_ids:employees.map(e=>e.id),dates:Array.from({length:7},(_,i)=>`2026-12-${String(i+7).padStart(2,"0")}`)});assert.equal(r.requested_assignments,700);assert.equal(r.totals.scheduled_minutes,336000);assert.equal(r.totals.planned_loaded_cost_cents,16800000);
});
