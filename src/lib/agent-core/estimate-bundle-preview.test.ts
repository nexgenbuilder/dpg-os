import {describe,it,expect} from "vitest";
import {estimatePreviewSchema,previewEstimateBundle} from "./estimate-bundle-preview";
import {operationInputSchema} from "./tool-schema";
const line={line_type:"MATERIAL" as const,responsibility:"DPG" as const,description:"Pavers",quantity:100,unit_code:"SQFT",unit_cost:10,waste_factor:0.1,burden_factor:0,crew_size:1,duration:1,allowance_amount:null,basis:"ESTIMATED" as const,source_ref:"Fixture only",factors:[]};
const scope={name:"Patio",quantity:100,unit_code:"SQFT",execution_method:"SELF_PERFORM" as const,commercial_class:"BASE" as const,selection:"INCLUDED" as const,lines:[line],factors:[]};
const input={scopes:[scope],project_factors:[],selling_price:2000,targets:{materials:33.33,labor:33.33,profit:33.33}};
describe("Estimate bundle preview",()=>{
 it("publishes a strict bounded discovery schema",()=>{expect(operationInputSchema(estimatePreviewSchema).properties?.["scopes"]).toMatchObject({minItems:1,maxItems:10});});
 it("uses waste and labor burden through the existing financial engine",()=>{
  const r=previewEstimateBundle({...input,scopes:[{...scope,lines:[line,{...line,line_type:"LABOR",description:"Crew",unit_code:"HOUR",unit_cost:25,waste_factor:0,burden_factor:0.2,crew_size:2,duration:8}]}]});
  expect(r.totals).toMatchObject({projected_cost:1580,projected_profit:420,margin_percent:21});
  expect(r).toMatchObject({verified:false,approved:false,saved:false});
 });
 it("withholds complete totals when a selected DPG cost is missing",()=>{
  const r=previewEstimateBundle({...input,scopes:[{...scope,lines:[{...line,unit_cost:null}]}]});
  expect(r.status).toBe("incomplete");expect(r.totals).toBeNull();expect(r.blockers).toHaveLength(1);
 });
 it("does not count excluded or unselected optional scopes in the priced scenario",()=>{
  const r=previewEstimateBundle({...input,scopes:[scope,{...scope,commercial_class:"OPTIONAL",selection:"NOT_INCLUDED",lines:[{...line,unit_cost:null}]},{...scope,commercial_class:"EXCLUDED",lines:[{...line,unit_cost:999}]}]});
  expect(r.totals?.projected_cost).toBe(1100);
 });
 it("never invents profit when no selling price is supplied",()=>{
  expect(previewEstimateBundle({...input,selling_price:null}).totals).toMatchObject({projected_cost:1100,projected_profit:null,margin_percent:null});
 });
 it("rejects purported verified prices and unknown inputs",()=>{
  expect(()=>estimatePreviewSchema.parse({...input,scopes:[{...scope,lines:[{...line,basis:"VERIFIED"}]}]})).toThrow();
  expect(()=>estimatePreviewSchema.parse({...input,approved:true})).toThrow();
 });
});

it("withholds totals for no selected scopes, invalid project factors and nonhourly labor",()=>{
 expect(previewEstimateBundle({...input,scopes:[{...scope,commercial_class:"EXCLUDED"}]}).totals).toBeNull();
 expect(previewEstimateBundle({...input,project_factors:[{name:"Invalid",factor_type:"UNIT_BASED",value:10,calculation_mode:"ADDITIVE"}]}).totals).toBeNull();
 expect(previewEstimateBundle({...input,scopes:[{...scope,lines:[{...line,line_type:"LABOR",unit_code:"DAY"}]}]}).totals).toBeNull();
});
it("exposes resolved line amounts and keeps missing prices null",()=>{
 const r=previewEstimateBundle({...input,scopes:[{...scope,lines:[line,{...line,description:"Unknown",unit_cost:null,basis:"UNKNOWN"}]}]});
 expect(r.scope_breakdown[0]!.lines[0]).toMatchObject({line_cost:1100,dpg_cost:1100});
 expect(r.scope_breakdown[0]!.lines[1]).toMatchObject({line_cost:null,dpg_cost:null});
 expect(r.totals).toBeNull();
});

it("documents actual labor formula and flags unreviewed quantities and zero burden",()=>{
 const r=previewEstimateBundle({...input,scopes:[{...scope,lines:[{...line,line_type:"LABOR",unit_code:"HOUR",quantity:999,crew_size:3,duration:24,unit_cost:48,burden_factor:0}]}]});
 expect(r.totals?.projected_cost).toBe(3456);
 expect(r.scope_breakdown[0]?.lines[0]).toMatchObject({person_hours:72,adjusted_quantity:72,base_cost:3456,rate_verification:"not_checked",quantity_verification:"not_verified"});
 expect(r.scope_breakdown[0]?.lines[0]?.formula).toContain("3 × 24");expect(r.warnings).toHaveLength(1);
});
