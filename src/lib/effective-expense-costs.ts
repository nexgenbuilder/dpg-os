import type {BusinessOperationContext} from "./agent-core/context.server";
import {readCompleteRows} from "./agent-core/complete-rows";
import {withReleaseSchema} from "./release-schema";
type Db=BusinessOperationContext["supabase"];
import type {EffectiveCost} from "./expense-cost-coverage";
export {assertExpenseCostCoverage,type EffectiveCost} from "./expense-cost-coverage";
export async function loadEffectiveExpenseCosts(db:Db,projectId?:string):Promise<EffectiveCost[]>{
 return readCompleteRows((from,to)=>{
  let q=withReleaseSchema(db).from("expense_project_cost_rows").select("*",{count:"exact"});
  if(projectId!==undefined)q=q.eq("project_id",projectId);
  return q.order("expense_date").order("id").range(from,to);
 });
}
