import {z} from "zod";
import {buildEstimateInput} from "../estimating/input";
import {calcEstimate,isScopePriced,priceFromMargin,round2} from "../estimating/calc";
import {patchRevision,REVISION_FIELDS,UUID,type RevisionSnapshot} from "./revision-edit-plan";

export const revisionEditSchema=z.object({
 source_version_id:z.string().min(36).max(36),
 source_fingerprint:z.string().min(32).max(32),
 revision_reason:z.string().min(1).max(500),
 changes:z.array(z.object({kind:z.enum(REVISION_FIELDS),record_id:z.string().min(36).max(36),value:z.number().min(0).max(1000000)}).strict()).max(50),
 catalog_replacements:z.array(z.object({line_id:z.string().min(36).max(36),kind:z.enum(["MATERIAL","LABOR","SUBCONTRACT"]),rate_id:z.string().min(36).max(36),entity_id:z.string().min(36).max(36),expected_unit_cost:z.number().min(0).max(1000000),expected_burden_factor:z.number().min(0).max(3).nullable(),description:z.string().min(1).max(500)}).strict()).max(20).describe("Explicit same-unit catalog replacements, including reviewed price and hourly labor burden. Empty array if none."),
 price_mode:z.enum(["KEEP_PRICE","SET_PRICE","TARGET_MARGIN"]),
 price_value:z.number().min(0).max(1000000).nullable()
}).strict();
export const revisionEditCommitSchema=revisionEditSchema.extend({request_id:z.string().min(8).max(100)}).strict();
export type RevisionEdit=z.infer<typeof revisionEditSchema>;
export function checkRevisionEdit(input:RevisionEdit){
 if(!UUID.test(input.source_version_id)||!/^[a-f0-9]{32}$/.test(input.source_fingerprint)||!input.revision_reason.trim()||
    (input.price_mode==="KEEP_PRICE"?input.price_value!==null:input.price_value===null||input.price_value<=0)||
    (input.price_mode==="TARGET_MARGIN"&&(input.price_value??0)>95)||
    (!input.changes.length&&!input.catalog_replacements.length&&input.price_mode==="KEEP_PRICE"))throw Error("Invalid revision edit or price mode.");
}
export function calculateRevisionEdit(snapshot:RevisionSnapshot,input:RevisionEdit){
 const checked=revisionEditSchema.parse(input);checkRevisionEdit(checked);
 if(snapshot.version.id!==checked.source_version_id||snapshot.source_fingerprint!==checked.source_fingerprint)throw Error("Source estimate changed; review again.");
 const patch=patchRevision(snapshot,checked.changes,checked.revision_reason,checked.catalog_replacements);
 const before=calcEstimate(buildEstimateInput(snapshot.scopes,snapshot.lines,snapshot.factors,Number(snapshot.version.selling_price)));
 const model=buildEstimateInput(patch.scopes,patch.lines,patch.factors,Number(snapshot.version.selling_price));
 const blockers:string[]=[];
 if(!model.scopes.some(s=>isScopePriced(s,model.includedOptionalScopeIds??[])))blockers.push("No priced scopes");
 for(const s of model.scopes.filter(s=>isScopePriced(s,model.includedOptionalScopeIds??[]))){
  if(!s.lines.length)blockers.push("Empty scope "+s.name);
  for(const l of s.lines.filter(l=>l.responsibility==="DPG")){
   const row=patch.lines.find(x=>x.id===l.id)!;
   if(!row.basis||row.basis==="UNKNOWN"||(l.lineType==="ALLOWANCE"?l.allowanceAmount<=0:l.unitCost<=0||(l.lineType==="LABOR"?l.unitCode!=="HOUR"||l.crewSize*l.duration<=0:l.quantity<=0)))blockers.push("Unresolved cost: "+l.description);
  }
 }
 const provisional=calcEstimate(model);
 const sellingPrice=checked.price_mode==="TARGET_MARGIN"?priceFromMargin(provisional.projectedCost,checked.price_value!):checked.price_mode==="SET_PRICE"?round2(checked.price_value!):before.sellingPrice;
 const after=calcEstimate({...model,sellingPrice});
 const summarize=(r:ReturnType<typeof calcEstimate>)=>({selling_price:r.sellingPrice,projected_cost:r.projectedCost,projected_profit:r.projectedProfit,margin_percent:r.marginPercent,markup_percent:r.markupPercent});
 const totals=summarize(after);
 if(Object.values(totals).some(n=>!Number.isFinite(n))||totals.selling_price<=0||totals.selling_price>1000000||totals.projected_cost<0||totals.projected_cost>10000000)blockers.push("Calculated totals outside rehearsal limits");
 return {source_fingerprint:checked.source_fingerprint,status:blockers.length?"incomplete":"provisional",blockers,changes:patch.details,catalog_replacements:patch.catalogDetails,catalog_revalidated:false,before:summarize(before),after:blockers.length?null:totals,approved:false,saved:false,note:"Scope quantities do not automatically scale lines. Catalog replacements are conditional on commit-time verification of reviewed prices and exact units. Existing catalog snapshots are historical; manual prices remove catalog evidence. Review all quantities and rates before approval."};
}
