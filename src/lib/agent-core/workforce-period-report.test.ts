import {describe,it,expect} from "vitest";
import {summarizeWorkforcePeriod,type WorkforcePeriodSource} from "./workforce-period-report";
const employee="11111111-1111-4111-8111-111111111111",project="22222222-2222-4222-8222-222222222222";
const source:WorkforcePeriodSource={as_of_date:"2026-12-08",generated_at:"2026-12-08T12:00:00Z",employees:[{id:employee,name:"Demo employee"}],projects:[{id:project,name:"Demo patio"}],days:[
 {id:"33333333-3333-4333-8333-333333333333",employee_id:employee,work_date:"2026-12-01",hourly_rate_cents:2500,burden_bps:2000,allocations:[{project_id:project,scheduled_minutes:300,actual_minutes:180},{project_id:null,scheduled_minutes:180,actual_minutes:240}]},
 {id:"44444444-4444-4444-8444-444444444444",employee_id:employee,work_date:"2026-12-02",hourly_rate_cents:2500,burden_bps:2000,allocations:[]},
 {id:"55555555-5555-4555-8555-555555555555",employee_id:employee,work_date:"2026-12-03",hourly_rate_cents:2500,burden_bps:2000,allocations:[{project_id:project,scheduled_minutes:480,actual_minutes:null}]}
]};
describe("Agent workforce period summary",()=>{
 it("uses latest split allocations once per day and reconciles project and employee costs",()=>{
  const r=summarizeWorkforcePeriod(source,"2026-12-01","2026-12-07");
  expect(r.day_count).toBe(3);expect(r.confirmedDays).toBe(1);expect(r.cancelledDays).toBe(1);expect(r.pendingDays).toBe(1);
  expect(r.totals).toMatchObject({plannedMinutes:960,actualMinutes:420,pendingMinutes:480,wageCents:17500,loadedCents:21000,plannedCents:48000});
  expect(r.projects.reduce((sum,p)=>sum+p.loadedCents,0)).toBe(r.totals.loadedCents);
  expect(r.employees[0]).toMatchObject({name:"Demo employee",actualMinutes:420});expect(r.reviewReady).toBe(false);
  expect(r.payment_executed).toBe(false);expect(r.period_close_executed).toBe(false);
  expect(r.exceptions).toHaveLength(1);expect(JSON.stringify(r)).not.toContain("hourly_rate_cents");
 });
 it("does not describe an empty or all-cancelled period as review ready",()=>{
  for(const days of [[],[source.days[1]!]])expect(summarizeWorkforcePeriod({...source,days},"2026-12-01","2026-12-07").reviewReady).toBe(false);
 });
 it("rejects duplicate days, mixed confirmation, invalid dates and invalid rate bounds",()=>{
  const run=(days:WorkforcePeriodSource["days"])=>summarizeWorkforcePeriod({...source,days},"2026-12-01","2026-12-07");
  expect(()=>run([source.days[0]!,source.days[0]!])).toThrow();
  expect(()=>run([{...source.days[0]!,hourly_rate_cents:-1}])).toThrow();
  expect(()=>run([{...source.days[0]!,work_date:"2026-02-30"}])).toThrow();
  expect(()=>run([{...source.days[0]!,allocations:[{project_id:project,scheduled_minutes:60,actual_minutes:null},{project_id:null,scheduled_minutes:60,actual_minutes:60}]}])).toThrow();
 });
});
