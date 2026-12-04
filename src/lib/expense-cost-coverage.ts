export type EffectiveCost={id:string;expense_id:string;project_id:string|null;amount:number;vendor:string;category:string;expense_date:string;receipt_url:string|null;allocation_revision:number};
type Parent={id:string;amount:number;project_id:string|null;category:string;expense_date:string;receipt_url:string|null};
function cents(v:number){const n=Math.round(Number(v)*100);if(!Number.isFinite(v)||!Number.isSafeInteger(n))throw Error("Invalid expense amount.");return n;}
/** Reject incomplete or internally inconsistent attribution, not merely unequal totals. */
export function assertExpenseCostCoverage(parents:readonly Parent[],costs:readonly EffectiveCost[]){
 const byId=new Map(parents.map(p=>[p.id,p]));
 if(byId.size!==parents.length)throw Error("Duplicate expense evidence; refresh report.");
 const groups=new Map<string,{revision:number;projects:Set<string|null>;sum:number}>(),ids=new Set<string>();
 for(const c of costs){
  const p=byId.get(c.expense_id);
  if(!p||ids.has(c.id)||!Number.isSafeInteger(c.allocation_revision)||c.allocation_revision<0||c.category!==p.category||c.expense_date!==p.expense_date||c.receipt_url!==p.receipt_url)throw Error("Expense attribution changed during reporting; refresh.");
  const group=groups.get(c.expense_id)??{revision:c.allocation_revision,projects:new Set<string|null>(),sum:0};
  if(group.revision!==c.allocation_revision||group.projects.has(c.project_id)||c.allocation_revision===0&&(c.id!==p.id||c.project_id!==p.project_id))throw Error("Mixed or duplicate expense allocation; refresh report.");
  group.projects.add(c.project_id);group.sum+=cents(c.amount);
  if(!Number.isSafeInteger(group.sum))throw Error("Expense allocation exceeds safe reporting range.");
  groups.set(c.expense_id,group);ids.add(c.id);
 }
 for(const p of parents){const group=groups.get(p.id);if(!group||group.sum!==cents(p.amount)||group.revision===0&&group.projects.size!==1)throw Error("Incomplete expense attribution; refresh report.");}
}
