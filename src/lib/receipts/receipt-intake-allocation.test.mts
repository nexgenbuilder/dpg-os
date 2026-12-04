import {test} from "node:test";
import assert from "node:assert/strict";
import {buildIntakeAssignments,restoreIntakeChoices,intakeReviewKey} from "./receipt-intake-allocation.ts";
const p="00000000-0000-4000-8000-000000000001";
test("explicit company and project choices round-trip in line order",()=>{const a=buildIntakeAssignments([p,"company"],2,[p]);assert.deepEqual(a,[{line:0,project_id:p},{line:1,project_id:null}]);assert.deepEqual(restoreIntakeChoices([...a].reverse(),2),[p,"company"]);});
test("rejects incomplete, unavailable or duplicate lines",()=>{assert.throws(()=>buildIntakeAssignments([p],2,[p]));assert.throws(()=>buildIntakeAssignments([""],1,[p]));assert.throws(()=>buildIntakeAssignments([p],1,[]));assert.throws(()=>restoreIntakeChoices([{line:0,project_id:p},{line:0,project_id:null}],2));});
test("review key changes with items, attribution or category",()=>{const a=buildIntakeAssignments([p],1,[p]);const k=intakeReviewKey({items:["A"]},a,"Materials");assert.notEqual(k,intakeReviewKey({items:["B"]},a,"Materials"));assert.notEqual(k,intakeReviewKey({items:["A"]},[{line:0,project_id:null}],"Materials"));assert.notEqual(k,intakeReviewKey({items:["A"]},a,"Equipment"));});
