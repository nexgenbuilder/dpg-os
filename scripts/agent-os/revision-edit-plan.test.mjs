import {test} from "node:test";
import assert from "node:assert/strict";
import {patchRevision} from "../../src/lib/agent-core/revision-edit-plan.ts";
const scope="11111111-1111-4111-8111-111111111111",line="22222222-2222-4222-8222-222222222222",labor="33333333-3333-4333-8333-333333333333";
const fixture=()=>({version:{id:"revision",status:"DRAFT",source_version_id:"source",selling_price:2000},scopes:[{id:scope,quantity:100}],lines:[{id:line,scope_id:scope,responsibility:"DPG",line_type:"MATERIAL",unit_code:"SQFT",quantity:100,unit_cost:10,basis:"VERIFIED",basis_source_ref:"Vendor rate",rate_snapshot:{rate:10}},{id:labor,scope_id:scope,responsibility:"DPG",line_type:"LABOR",unit_code:"HOUR",crew_size:2,duration:8,unit_cost:25,basis:"VERIFIED",rate_snapshot:{rate:25}}],factors:[]});
test("scope and line quantities are independently explicit; source is unchanged",()=>{
 const s=fixture(),p=patchRevision(s,[{kind:"scope_quantity",record_id:scope,value:120}],"Area change");
 assert.equal(p.scopes[0].quantity,120);assert.equal(p.lines[0].quantity,100);assert.equal(s.scopes[0].quantity,100);
});
test("quantity change preserves historical rate snapshot but downgrades line basis",()=>{
 const s=fixture(),p=patchRevision(s,[{kind:"line_quantity",record_id:line,value:120},{kind:"labor_duration",record_id:labor,value:10}],"Area change");
 assert.equal(p.lines[0].quantity,120);assert.equal(p.lines[1].duration,10);assert.equal(p.lines[0].basis,"ESTIMATED");assert.deepEqual(p.lines[0].rate_snapshot,{rate:10});assert.equal(s.lines[0].basis,"VERIFIED");
});
test("manual rate clears verification and snapshot, with reason",()=>{
 const s=fixture(),p=patchRevision(s,[{kind:"line_unit_cost",record_id:line,value:12}],"Provisional quote");
 assert.equal(p.lines[0].unit_cost,12);assert.equal(p.lines[0].basis,"ESTIMATED");assert.deepEqual(p.lines[0].rate_snapshot,{});assert.equal(p.lines[0].basis_source_ref,"Agent revision: Provisional quote");assert.equal(s.lines[0].unit_cost,10);
});
test("fails closed for locked or original versions, wrong record, duplicate and wrong field",()=>{
 const c={kind:"line_quantity",record_id:line,value:120};
 for(const s of [{...fixture(),version:{status:"APPROVED",source_version_id:"source"}},{...fixture(),version:{status:"DRAFT",source_version_id:null}}])assert.throws(()=>patchRevision(s,[c],"Edit"));
 for(const changes of [[c,c],[{...c,record_id:scope}],[{...c,record_id:labor}],[{...c,value:0}],[{kind:"labor_crew_size",record_id:labor,value:1.5}]])assert.throws(()=>patchRevision(fixture(),changes,"Edit"));
});

const rate="44444444-4444-4444-8444-444444444444",entity="55555555-5555-4555-8555-555555555555";
const replacement={line_id:line,kind:"MATERIAL",rate_id:rate,entity_id:entity,expected_unit_cost:18,expected_burden_factor:null,description:"Natural stone"};
test("explicit catalog substitution changes only the chosen line and remains conditional in preview",()=>{
 const s=fixture(),p=patchRevision(s,[{kind:"line_quantity",record_id:line,value:120}],"Upgrade",[replacement]);
 assert.equal(p.lines[0].description,"Natural stone");assert.equal(p.lines[0].quantity,120);assert.equal(p.lines[0].unit_cost,18);
 assert.equal(p.lines[0].material_id,entity);assert.equal(p.lines[0].basis,"ESTIMATED");assert.deepEqual(p.lines[0].rate_snapshot,{});
 assert.equal(p.lines[1].unit_cost,25);assert.equal(s.lines[0].unit_cost,10);assert.equal(p.catalogDetails[0].rate_id,rate);
});
test("labor replacements include explicit reviewed burden",()=>{
 const p=patchRevision(fixture(),[],"Rate update",[{...replacement,line_id:labor,kind:"LABOR",expected_unit_cost:30,expected_burden_factor:.25,description:"Crew"}]);
 assert.equal(p.lines[1].unit_cost,30);assert.equal(p.lines[1].burden_factor,.25);assert.equal(p.lines[1].labor_class_id,entity);
});
test("rejects conflicting, duplicate, invalid and mismatched catalog choices",()=>{
 for(const r of [[replacement,replacement],[{...replacement,line_id:labor}],[{...replacement,expected_unit_cost:0}],[{...replacement,expected_burden_factor:.2}],[{...replacement,line_id:labor,kind:"LABOR"}]])assert.throws(()=>patchRevision(fixture(),[],"Upgrade",r));
 assert.throws(()=>patchRevision(fixture(),[{kind:"line_unit_cost",record_id:line,value:12}],"Upgrade",[replacement]));
});
