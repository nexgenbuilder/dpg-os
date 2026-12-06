import {describe,it,expect} from "vitest";
import {estimateBundleSchema,prepareEstimateBundle} from "./estimate-bundle-persistence";
import {operationInputSchema} from "./tool-schema";
const line={line_type:"MATERIAL" as const,responsibility:"DPG" as const,description:"Pavers",quantity:100,unit_code:"SQFT",unit_cost:10,waste_factor:0.1,burden_factor:0,crew_size:1,duration:1,allowance_amount:null,basis:"ESTIMATED" as const,source_ref:"Provisional quote",factors:[]};
const scope={name:"Patio",quantity:100,unit_code:"SQFT",execution_method:"SELF_PERFORM" as const,commercial_class:"BASE" as const,selection:"INCLUDED" as const,lines:[line],factors:[]};
const input={opportunity_id:"11111111-1111-4111-8111-111111111111",request_id:"fixture-estimate-1",name:"Patio",rate_selections:[],bundle:{scopes:[scope],project_factors:[],selling_price:2000,targets:{materials:33.33,labor:33.33,profit:33.33}}};
describe("Provisional estimate persistence contract",()=>{
 it("generates server-owned totals from the existing calculator",()=>{
  expect(prepareEstimateBundle(input).totals).toEqual({selling_price:2000,projected_cost:1100,projected_profit:900,margin_percent:45,markup_percent:81.82});
  expect(operationInputSchema(estimateBundleSchema).properties).not.toHaveProperty("totals");
 });
 it("rejects missing price and unresolved selected costs",()=>{
  expect(()=>prepareEstimateBundle({...input,bundle:{...input.bundle,selling_price:null}})).toThrow();
  expect(()=>prepareEstimateBundle({...input,bundle:{...input.bundle,scopes:[{...scope,lines:[{...line,unit_cost:null}]}]}})).toThrow();
 });
 it("rejects an entirely excluded estimate and unit-based project factors",()=>{
  expect(()=>prepareEstimateBundle({...input,bundle:{...input.bundle,scopes:[{...scope,commercial_class:"EXCLUDED"}]}})).toThrow();
  expect(()=>prepareEstimateBundle({...input,bundle:{...input.bundle,project_factors:[{name:"Invalid",factor_type:"UNIT_BASED",value:10,calculation_mode:"ADDITIVE"}]}})).toThrow();
 });
 it("does not accept user-supplied totals or verification labels",()=>{
  expect(()=>prepareEstimateBundle({...input,totals:{projected_cost:1}} as never)).toThrow();
  expect(()=>prepareEstimateBundle({...input,bundle:{...input.bundle,scopes:[{...scope,lines:[{...line,basis:"VERIFIED" as never}]}]}})).toThrow();
 });
});

it("rejects duplicate, unmatched or wrong-type catalog selections",()=>{
 const selection={scope_index:0,line_index:0,kind:"MATERIAL" as const,rate_id:"30000000-0000-4000-8000-000000000001",entity_id:"10000000-0000-4000-8000-000000000001"};
 expect(prepareEstimateBundle({...input,rate_selections:[selection]}).input.rate_selections).toEqual([selection]);
 for(const bad of [[selection,selection],[{...selection,line_index:1}],[{...selection,kind:"LABOR" as const}],[{...selection,rate_id:"x".repeat(36)}]])expect(()=>prepareEstimateBundle({...input,rate_selections:bad})).toThrow();
});
