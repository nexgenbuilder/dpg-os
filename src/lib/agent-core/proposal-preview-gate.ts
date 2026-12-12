/** Pure proposal safety/readiness boundary. No external delivery or approval. */
export type ProposalReviewScope={id:string;commercial_class:string;customer_description?:string|null;is_selected?:boolean;quantity:number};
export type ProposalReviewLine={scope_id:string;responsibility:string;line_type:string;unit_code:string;quantity:number;crew_size:number;duration:number;unit_cost:number;allowance_amount:number;basis?:string|null;basis_source_ref?:string|null;rate_snapshot?:unknown};
export type ProposalReviewTotals={selling_price:number;projected_cost:number;projected_profit:number;projected_margin:number;projected_markup:number};
export function proposalReviewGate(input:{status:string;scopes:ProposalReviewScope[];lines:ProposalReviewLine[];blocking_questions:number;saved:ProposalReviewTotals;calculated:ProposalReviewTotals;customer_linked:boolean;property_linked:boolean;branding:Record<string,unknown>}){
 const blockers:string[]=[],warnings:string[]=[];
 if(!["DRAFT","IN_REVIEW"].includes(input.status))blockers.push("Choose a draft or in-review estimate; final documents use the existing approved-version route.");
 const active=input.scopes.filter(s=>s.commercial_class!=="EXCLUDED");
 const selected=active.filter(s=>s.commercial_class==="BASE"||s.is_selected);
 if(!selected.length)blockers.push("No priced scope selected.");
 if(new Set(input.scopes.map(s=>s.id)).size!==input.scopes.length||input.lines.some(l=>!input.scopes.some(s=>s.id===l.scope_id)))blockers.push("Incomplete or inconsistent scope relationships.");
 const values=Object.keys(input.calculated) as (keyof ProposalReviewTotals)[];
 if(values.some(k=>!Number.isFinite(Number(input.saved[k]))||!Number.isFinite(input.calculated[k])||Math.abs(Number(input.saved[k])-input.calculated[k])>0.005))blockers.push("Saved financial totals differ from recalculated totals.");
 if(input.calculated.selling_price<=0||input.calculated.selling_price>1000000||input.calculated.projected_cost<0||input.calculated.projected_cost>10000000)blockers.push("Selling price or cost outside draft preview limits.");
 if(!Number.isInteger(input.blocking_questions)||input.blocking_questions<0)blockers.push("Pricing question status unavailable.");
 else if(input.blocking_questions>0)blockers.push("Unresolved pricing questions.");
 if(!input.customer_linked)blockers.push("Customer not linked.");
 if(!input.property_linked)blockers.push("Property address not linked.");
 for(const k of ["company_name","license_number","phone","email","address","terms","payment_terms"]){
  if(typeof input.branding[k]!=="string"||!(input.branding[k] as string).trim())warnings.push("Confirm branding field: "+k);
 }
 let provisional=0,catalog=0;
 // Include unselected options/alternates: their displayed price must not be based on unresolved costs.
 for(const s of active){
  if(!s.customer_description?.trim())blockers.push("Missing customer-facing description: "+s.id);
  if(!Number.isFinite(Number(s.quantity))||Number(s.quantity)<0)blockers.push("Invalid scope quantity: "+s.id);
  const lines=input.lines.filter(l=>l.scope_id===s.id);
  if(!lines.length)blockers.push("Scope has no cost lines: "+s.id);
  for(const l of lines.filter(l=>l.responsibility==="DPG")){
   const amount=Number(l.line_type==="ALLOWANCE"?l.allowance_amount:l.unit_cost);
   const validQuantity=l.line_type==="ALLOWANCE"||(l.line_type==="LABOR"?l.unit_code==="HOUR"&&Number(l.crew_size)>0&&Number(l.duration)>0:Number(l.quantity)>0);
   if(!Number.isFinite(amount)||amount<=0||!validQuantity||!["VERIFIED","ESTIMATED","ASSUMPTION"].includes(l.basis??"")||(l.basis==="VERIFIED"&&!l.basis_source_ref?.trim()))blockers.push("Unresolved DPG cost in scope: "+s.id);
   if(l.basis!=="VERIFIED")provisional++;
   const snap=l.rate_snapshot;
   if(snap&&typeof snap==="object"&&!Array.isArray(snap)&&["vendor_rate_id","labor_rate_id","subcontractor_rate_id"].some(k=>Boolean((snap as Record<string,unknown>)[k])))catalog++;
  }
 }
 if(provisional)warnings.push(provisional+" cost lines have provisional assumptions.");
 if(catalog)warnings.push(catalog+" saved catalog references require current-rate review.");
 warnings.push("Review customer-facing free text, exclusions, allowance presentation and terms before approval. No final document or external delivery.");
 return {blockers:[...new Set(blockers)],warnings:[...new Set(warnings)],can_preview:blockers.length===0};
}
