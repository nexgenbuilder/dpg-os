import {allocateReceipt,type LineAssignment} from "../receipts/receipt-allocation";
import {receiptSchema,reviewReceipt} from "../receipts/receipt-review";
export type PostedReceiptSource={
 expense:{id:string;project_id:string|null;amount:number;vendor:string;category:string;expense_date:string;approval_status:string};
 reviewed:unknown;
 latest_plan:{revision:number;assignments:LineAssignment[];expected_project_id:string|null}|null;
 publication:{revision:number;assignments:LineAssignment[];project_totals:{project_id:string|null;total_cents:number}[]}|null;
 available_project_ids:string[];
 publication_enabled:boolean;
 generated_at:string;
};
// Older database-validated receipts may omit nullable catalog fields. Normalize
// missing evidence to null, never derive a quantity or unit price from the total.
function normalizePostedReceipt(value:unknown){
 if(!value||typeof value!=="object"||Array.isArray(value))return value;
 const raw=value as Record<string,unknown>;
 const items=Array.isArray(raw["items"])?raw["items"].map(i=>i&&typeof i==="object"&&!Array.isArray(i)?{sku:null,quantity:null,unit:null,unitPrice:null,...i}:i):raw["items"];
 return {...{receiptNumber:null,subtotal:null,warnings:["Original warning metadata not recorded."]},...raw,items};
}
export function buildReceiptAllocationReport(expenseId:string,s:PostedReceiptSource,assignments?:LineAssignment[]){
 if(s.expense?.id!==expenseId||!Array.isArray(s.available_project_ids)||typeof s.publication_enabled!=="boolean"||!Number.isFinite(Date.parse(s.generated_at)))throw Error("Incomplete receipt snapshot.");
 const receipt=receiptSchema.parse(normalizePostedReceipt(s.reviewed)),review=reviewReceipt(receipt);
 const amount=Number(s.expense.amount),total=Math.round(amount*100);
 if(!review.valid||!Number.isFinite(amount)||!Number.isSafeInteger(total)||total!==Math.round(Number(receipt.total)*100)||receipt.vendor?.trim()!==s.expense.vendor||receipt.date!==s.expense.expense_date)throw Error("Posted expense and reviewed receipt do not reconcile.");
 const revision=s.latest_plan?.revision??0,published=s.publication?.revision??0;
 if(!Number.isSafeInteger(revision)||revision<0||!Number.isSafeInteger(published)||published<0||published>revision)throw Error("Receipt allocation revision mismatch.");
 const current=s.publication?allocateReceipt(receipt,s.publication.assignments):allocateReceipt(receipt,receipt.items.map((_,line)=>({line,project_id:s.expense.project_id})));
 if(s.publication){
  const expected=new Map(current.projects.map(p=>[p.project_id,p.totalCents]));
  const actual=s.publication.project_totals;
  if(!Array.isArray(actual)||actual.length!==expected.size||new Set(actual.map(p=>p.project_id)).size!==actual.length||actual.some(p=>!expected.has(p.project_id)||expected.get(p.project_id)!==p.total_cents))throw Error("Published receipt totals do not reconcile.");
 }
 const proposal=assignments===undefined?null:allocateReceipt(receipt,assignments);
 if(proposal&&proposal.lines.some(l=>l.project_id!==null&&!s.available_project_ids.includes(l.project_id)))throw Error("Choose available project IDs.");
 const latest=s.latest_plan?allocateReceipt(receipt,s.latest_plan.assignments):null;
 return {expense:s.expense,receipt:{vendor:receipt.vendor,date:receipt.date,receipt_number:receipt.receiptNumber,currency:receipt.currency,items:receipt.items.map((item,line)=>({...item,line})),subtotal:receipt.subtotal,tax:receipt.tax,discount:receipt.discount,other_charges:receipt.otherCharges,total:receipt.total,warnings:receipt.warnings},
  effective_attribution:current.projects,counts_in_approved_cost_view:s.expense.approval_status==="approved",published_revision:published,latest_plan_revision:revision,latest_unpublished_plan:latest&&revision>published?{projects:latest.projects,expected_project_id:s.latest_plan!.expected_project_id,stale:s.latest_plan!.expected_project_id!==s.expense.project_id}:null,
  proposed_allocation:proposal,review_plan:proposal?{expense_id:expenseId,expected_project_id:s.expense.project_id,expected_revision:revision,assignments:proposal.lines.map(l=>({line:l.line,project_id:l.project_id}))}:null,
  publication_enabled:s.publication_enabled,generated_at:s.generated_at,saved:false,published:false,
  limitations:["Reviewed posted evidence only; no personal draft content, original file, storage URL or fingerprint.","A proposed allocation is not a saved plan, publication, expense approval, material purchase record or payment. Approved cost reporting uses only the effective published allocation or existing expense attribution."]};
}
