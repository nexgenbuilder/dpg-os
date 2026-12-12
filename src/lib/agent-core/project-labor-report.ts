import {buildEstimateInput,type ScopeRow,type FactorAppRow} from "../estimating/input";
import {calcEstimate} from "../estimating/calc";
import type {EstimateCostLineRow} from "../estimating/data";
import {projectLaborIntelligence,type ProjectLaborRow} from "../project-labor-intelligence";
type BudgetSource={id:string;version_id:string;selling_price:number;snapshot:{scopes:ScopeRow[];lines:EstimateCostLineRow[];factors:FactorAppRow[]}};
export type ProjectLaborSource={project:{id:string;name:string;project_code:string};budget:BudgetSource|null;allocations:ProjectLaborRow[];approved_change_count:number;generated_at:string};
export function buildProjectLaborReport(projectId:string,s:ProjectLaborSource){
 if(s.project?.id!==projectId||!Array.isArray(s.allocations)||s.allocations.length>10000||!Number.isInteger(s.approved_change_count)||s.approved_change_count<0||!Number.isFinite(Date.parse(s.generated_at)))throw Error("Incomplete project labor snapshot.");
 let original:number|null=null;
 if(s.budget!==null){
  const {snapshot,selling_price}=s.budget;
  if(!snapshot||!Array.isArray(snapshot.scopes)||!Array.isArray(snapshot.lines)||!Array.isArray(snapshot.factors)||!Number.isFinite(Number(selling_price)))throw Error("Original budget unavailable.");
  original=calcEstimate(buildEstimateInput(snapshot.scopes,snapshot.lines,snapshot.factors,Number(selling_price))).byCategory.LABOR;
 }
 return {project:s.project,...projectLaborIntelligence(projectId,s.allocations,original),accepted_version_id:s.budget?.version_id??null,approved_change_count:s.approved_change_count,generated_at:s.generated_at,complete_cost_to_finish:false,change_order_labor_included:false};
}
