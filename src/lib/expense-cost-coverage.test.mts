import {test} from "node:test";
import assert from "node:assert/strict";
import {assertExpenseCostCoverage,type EffectiveCost} from "./expense-cost-coverage.ts";
const p={id:"receipt",project_id:"a",amount:100,category:"Materials",expense_date:"2026-12-01",receipt_url:null};
const row:EffectiveCost={...p,expense_id:p.id,vendor:"Fixture",allocation_revision:0};
const split=[{...row,id:"receipt:a",amount:60,allocation_revision:1},{...row,id:"receipt:company",project_id:null,amount:40,allocation_revision:1}];
test("one original or one coherent split preserves the expense total",()=>{assert.doesNotThrow(()=>assertExpenseCostCoverage([p],[row]));assert.doesNotThrow(()=>assertExpenseCostCoverage([p],split));});
test("mixed revisions fail even when all cents reconcile",()=>{assert.throws(()=>assertExpenseCostCoverage([p],[split[0]!,{...split[1]!,allocation_revision:2}]));assert.throws(()=>assertExpenseCostCoverage([p],[{...row,amount:60},split[1]!]));});
test("duplicate projects, duplicate evidence and partial reads fail closed",()=>{assert.throws(()=>assertExpenseCostCoverage([p],[split[0]!,{...split[1]!,project_id:"a"}]));assert.throws(()=>assertExpenseCostCoverage([p,p],[row]));assert.throws(()=>assertExpenseCostCoverage([p],[split[0]!]));assert.throws(()=>assertExpenseCostCoverage([p],[{...row,amount:NaN}]));});
