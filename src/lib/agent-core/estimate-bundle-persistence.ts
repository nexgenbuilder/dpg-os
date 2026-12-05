import { z } from "zod";
import { estimatePreviewSchema, previewEstimateBundle } from "./estimate-bundle-preview";
import { round2 } from "../estimating/calc";

export const estimateBundleSchema=z.object({
 opportunity_id:z.string().min(36).max(36),
 request_id:z.string().min(8).max(100),
 name:z.string().min(1).max(200),
 bundle:estimatePreviewSchema
}).strict();

export function prepareEstimateBundle(input:z.infer<typeof estimateBundleSchema>){
 const checked=estimateBundleSchema.parse(input);
 if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(checked.opportunity_id)||! /^[a-zA-Z0-9_-]{8,100}$/.test(checked.request_id)||!checked.name.trim())throw Error("Invalid estimate identity.");
 if(checked.bundle.project_factors.some(f=>f.factor_type==="UNIT_BASED"))throw Error("Project factors cannot be unit-based.");
 if(!checked.bundle.scopes.some(s=>s.commercial_class==="BASE"||(["OPTIONAL","ALTERNATE"].includes(s.commercial_class)&&s.selection==="INCLUDED")))throw Error("Select at least one priced scope.");
 const preview=previewEstimateBundle(checked.bundle);
 const t=preview.totals;
 if(!t||t.selling_price===null||round2(t.selling_price)<=0||t.projected_profit===null||t.margin_percent===null||t.markup_percent===null)throw Error("Resolve missing costs and supply a positive draft selling price before saving.");
 const totals={selling_price:round2(t.selling_price),projected_cost:t.projected_cost,projected_profit:t.projected_profit,margin_percent:t.margin_percent,markup_percent:t.markup_percent};
 if(Object.values(totals).some(v=>!Number.isFinite(v))||totals.projected_cost>10000000)throw Error("Estimate exceeds rehearsal limits.");
 return {input:checked,totals};
}
