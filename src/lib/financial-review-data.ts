import {loadEffectiveExpenseCosts,assertExpenseCostCoverage} from "./effective-expense-costs";
import type {BusinessOperationContext} from "./agent-core/context.server";
import {readCompleteRows} from "./agent-core/complete-rows";
import {reviewFinancials} from "./financial-review";
type Db=BusinessOperationContext["supabase"];
import {requireFinanceEmployee} from "./financial-report-auth";
export async function loadFinancialReview(db:Db,now=new Date(),verifiedEmployeeId?:string){
 await requireFinanceEmployee(db,verifiedEmployeeId);
 const [projects,invoices,payments,expenses,changes,effectiveCosts]=await Promise.all([
 readCompleteRows((from,to)=>db.from("projects").select("id,name,project_code,status,contract_value,estimated_cost",{count:"exact"}).order("id").range(from,to)),
 readCompleteRows((from,to)=>db.from("invoices").select("id,invoice_number,project_id,total,status,due_date",{count:"exact"}).order("id").range(from,to)),
 readCompleteRows((from,to)=>db.from("payments").select("id,invoice_id,project_id,amount",{count:"exact"}).order("id").range(from,to)),
 readCompleteRows((from,to)=>db.from("expenses").select("id,project_id,vendor,category,expense_date,amount,receipt_url",{count:"exact"}).eq("approval_status","approved").order("id").range(from,to)),
 readCompleteRows((from,to)=>db.from("change_orders").select("id,project_id,status,amount,cost_impact",{count:"exact"}).order("id").range(from,to)),
 loadEffectiveExpenseCosts(db)
 ]);
 assertExpenseCostCoverage(expenses,effectiveCosts);
 return reviewFinancials(projects,invoices,payments,expenses,changes,now,effectiveCosts);
}
