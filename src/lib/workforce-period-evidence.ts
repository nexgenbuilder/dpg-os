export type ExpenseEvidence={id:string;vendor:string;category:string;amount:number;expense_date:string;project_id:string|null};
export function expenseEvidence(e:ExpenseEvidence):ExpenseEvidence{
 if(!Number.isFinite(e.amount)||e.amount<=0)throw Error("Invalid expense amount.");
 return {id:e.id,vendor:e.vendor,category:e.category,amount:e.amount,expense_date:e.expense_date,project_id:e.project_id};
}
export function compareExpenseEvidence(reviewed:unknown,current:ExpenseEvidence|undefined){
 if(!reviewed||typeof reviewed!=="object"||!current)return "unavailable" as const;
 const r=reviewed as Record<string,unknown>;
 return Object.entries(expenseEvidence(current)).every(([k,v])=>r[k]===v)?"matches" as const:"changed" as const;
}
export function linkedExpenseTotals(links:readonly {expense_id:string;reviewed_expense:unknown}[],current:readonly ExpenseEvidence[]){
 const byId=new Map(current.map(e=>[e.id,e])),seen=new Set<string>();let cents=0,needsReview=0;
 for(const link of links){if(seen.has(link.expense_id))throw Error("Duplicate expense link.");seen.add(link.expense_id);
 const expense=byId.get(link.expense_id);
 if(!expense||!Number.isFinite(expense.amount)||expense.amount<=0||compareExpenseEvidence(link.reviewed_expense,expense)!=="matches"){needsReview++;continue;}
 cents+=Math.round(expense.amount*100);}
 return {matchedCents:cents,needsReview};
}
