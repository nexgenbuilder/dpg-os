import {describe,it,expect} from "vitest";
import {hoursToMinutes,workforceCost} from "./workforce-cost";
describe("workforce calculations",()=>{
 it("separates pending, confirmed zero and actual worked time with saved rates",()=>{
 const base={scheduled_minutes:480,hourly_rate_cents:2500,burden_bps:2000};
 expect(workforceCost([{...base,actual_minutes:null},{...base,actual_minutes:0},{...base,actual_minutes:360}])).toEqual({scheduledMinutes:1440,actualMinutes:360,pendingMinutes:480,confirmed:2,scheduledCents:72000,actualCents:15000,loadedActualCents:18000});
 });
 it("converts bounded decimal hours",()=>{expect(hoursToMinutes("7.5")).toBe(450);expect(hoursToMinutes("0",true)).toBe(0);for(const x of ["","-1","25","NaN","0"])expect(()=>hoursToMinutes(x)).toThrow();});
});
