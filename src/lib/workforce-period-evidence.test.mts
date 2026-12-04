import {test} from "node:test";
import assert from "node:assert/strict";
import {expenseEvidence,linkedExpenseTotals,compareExpenseEvidence} from "./workforce-period-evidence.ts";
const e={id:"e",vendor:"Payroll provider",category:"Labor",amount:240,expense_date:"2026-12-04",project_id:null};
test("matching evidence uses existing recorded expense only",()=>assert.deepEqual(linkedExpenseTotals([{expense_id:e.id,reviewed_expense:expenseEvidence(e)}],[e]),{matchedCents:24000,needsReview:0}));
test("changed amount or project is not counted as matching",()=>{assert.equal(compareExpenseEvidence(e,{...e,project_id:"project"}),"changed");assert.deepEqual(linkedExpenseTotals([{expense_id:e.id,reviewed_expense:e}],[{...e,amount:250}]),{matchedCents:0,needsReview:1});});
test("missing and duplicate references fail safely",()=>{const link={expense_id:e.id,reviewed_expense:e};assert.deepEqual(linkedExpenseTotals([link],[]),{matchedCents:0,needsReview:1});assert.throws(()=>linkedExpenseTotals([link,link],[e]));});
