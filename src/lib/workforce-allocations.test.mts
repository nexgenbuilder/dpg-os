import {test} from "node:test";
import assert from "node:assert/strict";
import {validateAllocations,currentDaySummary,costRows} from "./workforce-allocations.ts";
const project="12345678-1234-1234-1234-123456789abc";
const day={id:"day",employee_id:"employee",work_date:"2026-12-04",hourly_rate_cents:2500,burden_bps:2000,original_actual_minutes:480,revision:1,allocations:[{project_id:project,scheduled_minutes:180,actual_minutes:180},{project_id:null,scheduled_minutes:300,actual_minutes:300}]};
test("split day totals and original saved rates",()=>{assert.equal(currentDaySummary(day).actual_minutes,480);assert.equal(costRows([day]).length,2);assert.ok(costRows([day]).every(r=>r.hourly_rate_cents===2500));});
test("reject duplicates, over 24 hours and mixed confirmation",()=>{assert.throws(()=>validateAllocations([day.allocations[0],day.allocations[0]]));assert.throws(()=>validateAllocations([{...day.allocations[0],actual_minutes:1440},day.allocations[1]]));assert.throws(()=>validateAllocations([{...day.allocations[0],actual_minutes:null},day.allocations[1]]));});
test("cancellation has no cost; pending and absence differ",()=>{assert.equal(currentDaySummary({...day,allocations:[]}).cancelled,true);assert.deepEqual(costRows([{...day,allocations:[]}]),[]);assert.equal(currentDaySummary({...day,allocations:[{...day.allocations[0],actual_minutes:null}]}).actual_minutes,null);assert.equal(currentDaySummary({...day,allocations:[{...day.allocations[0],actual_minutes:0}]}).actual_minutes,0);});
