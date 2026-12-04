import {test} from "node:test";
import assert from "node:assert/strict";
import {shiftWorkDate,weekDates,scheduleConflicts} from "./workforce-week.ts";
test("Monday week crosses month and year",()=>assert.deepEqual(weekDates("2027-01-01"),["2026-12-28","2026-12-29","2026-12-30","2026-12-31","2027-01-01","2027-01-02","2027-01-03"]));
test("calendar date arithmetic across DST and leap day",()=>{assert.equal(shiftWorkDate("2026-03-08",1),"2026-03-09");assert.equal(shiftWorkDate("2028-02-28",1),"2028-02-29");assert.throws(()=>weekDates("2026-02-30"));});
test("only selected employee/date intersections conflict",()=>{const rows=[{employee_id:"a",work_date:"2026-12-01"},{employee_id:"b",work_date:"2026-12-01"},{employee_id:"a",work_date:"2026-12-02"}];assert.deepEqual(scheduleConflicts(rows,["a"],["2026-12-01"]),[rows[0]]);assert.deepEqual(scheduleConflicts(rows,["b"],["2026-12-02"]),[]);});
