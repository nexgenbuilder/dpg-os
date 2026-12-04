import type {BusinessOperationContext} from "./agent-core/context.server";
import {readCompleteRows} from "./agent-core/complete-rows";
type Db=BusinessOperationContext["supabase"];
export type EffectiveCost={id:string;expense_id:string;project_id:string|null;amount:number;vendor:string;category:string;expense_date:string;receipt_url:string|null;allocation_revision:number};
export async function loadEffectiveExpenseCosts(db:Db,projectId?:string):Promise<EffectiveCost[]>{
 return readCompleteRows((from,to)=>{
  let q=db.from("expense_project_cost_rows").select("*",{count:"exact"});
  if(projectId!==undefined)q=q.eq("project_id",projectId);
  return q.order("expense_date").order("id").range(from,to);
 });
}
const cents=(v:number)=>{const n=Math.round(Number(v)*100);if(!Number.isSafeInteger(n))throw Error("Invalid expense amount.");return n;};
/** A separate parent read is used for evidence/counts, never for allocated costs.
 * Fail closed on inconsistent or incomplete reads rather than inventing totals. */
export function assertExpenseCostCoverage(parents:readonly {id:string;amount:number;project_id:string|null;category:string;expense_date:string;receipt_url:string|null}[],costs:readonly EffectiveCost[]){
 const byId=new Map(parents.map(p=>[p.id,p])),sums=new Map<string,number>(),ids=new Set<string>();
 for(const c of costs){
  const p=byId.get(c.expense_id);
  if(!p||ids.has(c.id)||c.category!==p.category||c.expense_date!==p.expense_date||c.receipt_url!==p.receipt_url||c.allocation_revision===0&&c.project_id!==p.project_id)throw Error("Expense attribution changed during reporting; refresh.");
  ids.add(c.id);sums.set(c.expense_id,(sums.get(c.expense_id)??0)+cents(c.amount));
 }
 for(const p of parents)if(!sums.has(p.id)||sums.get(p.id)!==cents(p.amount))throw Error("Incomplete expense attribution; refresh report.");
}
