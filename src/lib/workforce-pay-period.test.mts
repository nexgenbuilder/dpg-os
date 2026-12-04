import {test} from "node:test";
import assert from "node:assert/strict";
import {buildPayPeriodReport,validatePayPeriod,payPeriodCsv} from "./workforce-pay-period.ts";
const day=(id:string,date:string,allocations:{project_id:string|null;scheduled_minutes:number;actual_minutes:number|null}[])=>({id,employee_id:"employee",work_date:date,hourly_rate_cents:2500,burden_bps:2000,allocations});
test("split day counts once and costs reconcile across projects and employee",()=>{
 const r=buildPayPeriodReport([day("a","2026-12-01",[{project_id:"pool",scheduled_minutes:180,actual_minutes:180},{project_id:"kitchen",scheduled_minutes:300,actual_minutes:300}])],"2026-12-01","2026-12-07","2026-12-08");
 assert.equal(r.confirmedDays,1);assert.equal(r.totals.wageCents,20000);assert.equal(r.totals.loadedCents,24000);assert.equal(r.projects.reduce((s,p)=>s+p.loadedCents,0),r.totals.loadedCents);assert.equal(r.employees[0]!.actualMinutes,480);assert.equal(r.reviewReady,true);
});
test("pending, future, absence and canceled days remain distinct",()=>{
 const a={project_id:null,scheduled_minutes:480,actual_minutes:null};const r=buildPayPeriodReport([day("a","2026-12-01",[a]),day("b","2026-12-02",[{...a,actual_minutes:0}]),day("c","2026-12-03",[]),day("d","2026-12-05",[a])],"2026-12-01","2026-12-07","2026-12-04");
 assert.deepEqual([r.pendingDays,r.futureDays,r.absentDays,r.cancelledDays,r.confirmedDays],[1,1,1,1,1]);assert.equal(r.totals.wageCents,0);assert.equal(r.reviewReady,false);
});
test("invalid period and duplicate days fail closed",()=>{
 assert.equal(validatePayPeriod("2026-12-01","2026-12-31"),31);for(const [a,b] of [["2026-02-30","2026-03-01"],["2026-12-02","2026-12-01"],["2026-12-01","2027-01-01"]])assert.throws(()=>validatePayPeriod(a!,b!));
 const d=day("a","2026-12-01",[]);assert.throws(()=>buildPayPeriodReport([d,d],"2026-12-01","2026-12-07","2026-12-08"));assert.throws(()=>buildPayPeriodReport([d],"2026-12-02","2026-12-07","2026-12-08"));
});
test("CSV quotes names and neutralizes spreadsheet formulas",()=>assert.equal(payPeriodCsv([["=HYPERLINK(\"x\")","a,b",-10],["  +1","normal",0]]),'"\'=HYPERLINK(""x"")","a,b","-10"\r\n"\'  +1","normal","0"\r\n'));
