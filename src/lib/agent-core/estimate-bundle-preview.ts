import { z } from "zod";
import { calcEstimate, compareTargets, isScopePriced } from "../estimating/calc";
import { LINE_TYPES, RESPONSIBILITIES, EXECUTION_METHODS, COMMERCIAL_CLASSES, type EstimateInput } from "../estimating/types";

// Supplied numbers are provisional, never catalog-verified. The persistence
// workflow must independently resolve and snapshot saved rate IDs.
const amount=z.number().min(0).max(1000000);
const factor=z.object({name:z.string().min(1).max(100),factor_type:z.enum(["PERCENTAGE","FLAT","UNIT_BASED"]),value:amount,calculation_mode:z.enum(["ADDITIVE","COMPOUND"])}).strict();
const line=z.object({
 line_type:z.enum(LINE_TYPES),responsibility:z.enum(RESPONSIBILITIES),description:z.string().min(1).max(500),
 quantity:z.number().min(0).max(100000).describe("Material/subcontract quantity before waste. Hourly labor uses crew_size × duration instead; quantity does not multiply labor cost."),unit_code:z.string().min(1).max(30),unit_cost:amount.nullable(),
 waste_factor:z.number().min(0).max(1),burden_factor:z.number().min(0).max(3).describe("Decimal labor burden: 0.18 means 18%. Catalog-linked labor must match the selected rate burden; zero does not establish actual payroll burden."),
 crew_size:z.number().int().min(1).max(100).describe("Number of workers for hourly labor. Use 1 when duration is total person-hours."),duration:z.number().min(0).max(10000).describe("Hours per worker for hourly labor; crew_size × duration gives total person-hours."),
 allowance_amount:amount.nullable(),basis:z.enum(["ESTIMATED","ASSUMPTION","UNKNOWN"]),source_ref:z.string().min(1).max(500).nullable(),
 factors:z.array(factor).max(5)
}).strict();
const scope=z.object({
 name:z.string().min(1).max(200),quantity:z.number().min(0).max(100000),unit_code:z.string().min(1).max(30),
 execution_method:z.enum(EXECUTION_METHODS),commercial_class:z.enum(COMMERCIAL_CLASSES),
 selection:z.enum(["INCLUDED","NOT_INCLUDED"]),lines:z.array(line).max(20),factors:z.array(factor).max(5)
}).strict();
export const estimatePreviewSchema=z.object({
 scopes:z.array(scope).min(1).max(10),project_factors:z.array(factor).max(5),
 selling_price:amount.nullable(),
 targets:z.object({materials:z.number().min(0).max(100),labor:z.number().min(0).max(100),profit:z.number().min(0).max(100)}).strict()
}).strict();
type Preview=z.infer<typeof estimatePreviewSchema>;
function mapFactors(items:z.infer<typeof factor>[],prefix:string){
 return items.map((f,i)=>({id:prefix+"-"+i,name:f.name,factorType:f.factor_type,value:f.value,calculationMode:f.calculation_mode,appliesTo:"ALL"}));
}
export function previewEstimateBundle(input:Preview){
 const checked=estimatePreviewSchema.parse(input);
 const model:EstimateInput={
  scopes:checked.scopes.map((s,i)=>({id:"scope-"+i,name:s.name,quantity:s.quantity,unitCode:s.unit_code,executionMethod:s.execution_method,commercialClass:s.commercial_class,
   factors:mapFactors(s.factors,"scope-factor-"+i),
   lines:s.lines.map((l,j)=>({id:"line-"+i+"-"+j,lineType:l.line_type,responsibility:l.responsibility,description:l.description,quantity:l.quantity,unitCode:l.unit_code,
    unitCost:l.unit_cost??0,wasteFactor:l.waste_factor,burdenFactor:l.burden_factor,crewSize:l.crew_size,duration:l.duration,allowanceAmount:l.allowance_amount??0,markupPercent:0,factors:mapFactors(l.factors,"line-factor-"+i+"-"+j)}))})),
  includedOptionalScopeIds:checked.scopes.flatMap((s,i)=>s.selection==="INCLUDED"&&["OPTIONAL","ALTERNATE"].includes(s.commercial_class)?["scope-"+i]:[]),
  projectFactors:mapFactors(checked.project_factors,"project-factor"),sellingPrice:checked.selling_price??0
 };
 const blockers:{scope:string;line:string|null;reason:string}[]=[];
 if(!model.scopes.some(s=>isScopePriced(s,model.includedOptionalScopeIds!)))blockers.push({scope:"Project",line:null,reason:"No selected scope"});
 if(checked.project_factors.some(f=>f.factor_type==="UNIT_BASED"))blockers.push({scope:"Project",line:null,reason:"Project factors cannot be unit-based"});
 for(const [i,s] of checked.scopes.entries()){
  if(!isScopePriced(model.scopes[i]!,model.includedOptionalScopeIds!))continue;
  if(!s.lines.length)blockers.push({scope:s.name,line:null,reason:"Scope has no cost lines"});
  for(const l of s.lines){
   if(l.responsibility!=="DPG")continue;
   if(l.line_type==="LABOR"&&l.unit_code!=="HOUR")blockers.push({scope:s.name,line:l.description,reason:"Labor requires hourly units"});
   const price=l.line_type==="ALLOWANCE"?l.allowance_amount:l.unit_cost;
   if(price===null||price<=0||l.basis==="UNKNOWN")blockers.push({scope:s.name,line:l.description,reason:"Missing or unresolved cost basis"});
   if(l.line_type!=="ALLOWANCE"&&(l.line_type==="LABOR"?l.crew_size*l.duration:l.quantity)<=0)blockers.push({scope:s.name,line:l.description,reason:"Missing positive quantity or labor duration"});
  }
 }
 const result=calcEstimate(model);
 const complete=blockers.length===0;
 const priced=checked.selling_price!==null&&result.sellingPrice>0;
 const totals=complete?{
  by_category:result.byCategory,projected_cost:result.projectedCost,
  selling_price:checked.selling_price===null?null:result.sellingPrice,projected_profit:priced?result.projectedProfit:null,
  margin_percent:priced?result.marginPercent:null,markup_percent:priced?result.markupPercent:null,
  target_comparison:priced?compareTargets(result,checked.targets):null
 }:null;
 return {status:complete?"provisional":"incomplete",blockers,totals,scope_count:checked.scopes.length,
  scope_breakdown:result.scopes.map((s,i)=>({name:s.scope.name,commercial_class:s.scope.commercialClass,selected:isScopePriced(s.scope,model.includedOptionalScopeIds!),
   lines:checked.scopes[i]!.lines.map((l,j)=>{const calculated=s.lines[j]!;const known=l.basis!=="UNKNOWN"&&(l.line_type==="ALLOWANCE"?(l.allowance_amount??0)>0:(l.unit_cost??0)>0&&(l.line_type==="LABOR"?l.unit_code==="HOUR"&&l.crew_size*l.duration>0:l.quantity>0));return {description:l.description,basis:l.basis,source_ref:l.source_ref,rate_verification:"not_checked" as const,quantity_verification:"not_verified" as const,formula:calculated.formula,adjusted_quantity:calculated.adjustedQuantity,person_hours:l.line_type==="LABOR"?calculated.adjustedQuantity:null,base_cost:known?calculated.baseAmount:null,line_cost:known?calculated.totalAmount:null,dpg_cost:known?calculated.dpgCost:l.responsibility!=="DPG"?0:null};})})),
  warnings:checked.scopes.flatMap((s,i)=>s.lines.flatMap((l,j)=>l.line_type==="LABOR"&&l.responsibility==="DPG"&&l.burden_factor===0&&isScopePriced(model.scopes[i]!,model.includedOptionalScopeIds!)?[{scope_index:i,line_index:j,message:"Zero labor burden supplied; confirm actual loaded labor cost before approval."}]:[])),
  verified:false,approved:false,saved:false,note:"Hypothetical calculation using DPG's existing financial engine. Supplied rates are not verified; no estimate records or approvals were created."};
}
