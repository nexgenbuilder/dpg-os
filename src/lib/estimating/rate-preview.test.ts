import { expect,it } from "vitest";
import { compareSelectedRate, type CatalogQuote } from "./rate-preview";
import type { EstimateInput } from "./types";

const input:EstimateInput={sellingPrice:1000,projectFactors:[],scopes:[{id:"scope",name:"Patio",quantity:10,unitCode:"SQFT",executionMethod:"SELF_PERFORM",commercialClass:"BASE",factors:[],lines:[{id:"line",lineType:"MATERIAL",responsibility:"DPG",description:"Pavers",quantity:10,unitCode:"SQFT",unitCost:20,wasteFactor:0,burdenFactor:0,crewSize:1,duration:1,allowanceAmount:0,markupPercent:0,factors:[]}]}]};
const quote:CatalogQuote={id:"rate",kind:"MATERIAL",entityId:"material",vendorId:"vendor",unit:"SQFT",rate:30,burden:0,effective:"2026-01-01",expires:null,current:true,active:true,method:null};
it("compares the selected rate using the shared engine without modifying the estimate",()=>{
  const before=JSON.stringify(input);
  expect(compareSelectedRate(input,"scope","line",quote,"2026-12-03")).toMatchObject({before:{cost:200},after:{cost:300},costDelta:100,profitDelta:-100});
  expect(JSON.stringify(input)).toBe(before);
});
it.each([{current:false},{active:false},{unit:"EA"},{effective:"2027-01-01"},{expires:"2026-12-02"},{rate:0}])("rejects invalid source rates %j",(changes)=>{
  expect(()=>compareSelectedRate(input,"scope","line",{...quote,...changes},"2026-12-03")).toThrow();
});
it("rejects a line outside the selected scope",()=>{expect(()=>compareSelectedRate(input,"other","line",quote,"2026-12-03")).toThrow();});
