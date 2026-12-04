import type { BusinessOperationContext } from "../agent-core/context.server";
import { loadReviewInput } from "./review-input";
import { calcEstimate, round2 } from "./calc";
import type { EstimateInput, CostLineInput } from "./types";
import { isVersionLocked } from "./types";

export type RateKind = "MATERIAL" | "LABOR" | "SUBCONTRACT";
export type CatalogQuote = { id:string; kind:RateKind; entityId:string; vendorId:string|null; unit:string; rate:number; burden:number; effective:string; expires:string|null; current:boolean; active:boolean; method:string|null };
export type RateSelection = { version_id:string; scope_id:string; line_id:string; kind:RateKind; rate_id:string };

export function validateQuote(quote: CatalogQuote, line: CostLineInput, today: string) {
  if (!quote.current || !quote.active || quote.effective > today || (quote.expires !== null && quote.expires < today))
    throw new Error("The selected catalog rate is not currently valid.");
  if (quote.kind !== line.lineType || quote.unit !== line.unitCode)
    throw new Error("The selected rate does not match the line type and unit.");
  if (!Number.isFinite(quote.rate) || quote.rate <= 0 || !Number.isFinite(quote.burden) || quote.burden < 0)
    throw new Error("The selected catalog price is invalid.");
  const units = line.lineType === "LABOR" ? line.crewSize * line.duration : line.quantity;
  if (!Number.isFinite(units) || units <= 0) throw new Error("Set a positive quantity or crew duration before pricing.");
  if (line.responsibility !== "DPG") throw new Error("Only DPG-responsible lines can use this preview.");
  if (line.lineType === "LABOR" && quote.method !== "HOURLY") throw new Error("This preview requires an hourly labor rate; review other cost methods manually.");
}

/** Compare complete estimate totals at the saved selling price. Never mutate input. */
export function compareSelectedRate(input: EstimateInput, scopeId:string, lineId:string, quote:CatalogQuote, today:string) {
  const scope = input.scopes.find(s=>s.id===scopeId);
  const line = scope?.lines.find(l=>l.id===lineId);
  if (!scope || !line || scope.commercialClass==="EXCLUDED") throw new Error("Choose a line in a non-excluded scope.");
  validateQuote(quote,line,today);
  const next = {...input,scopes:input.scopes.map(s=>s.id===scopeId?{...s,lines:s.lines.map(l=>l.id===lineId?{...l,unitCost:quote.rate,burdenFactor:quote.kind==="LABOR"?quote.burden:l.burdenFactor}:l)}:s)};
  const pick=(x:ReturnType<typeof calcEstimate>)=>({cost:x.projectedCost,price:x.sellingPrice,profit:x.projectedProfit,margin:x.marginPercent});
  const before=pick(calcEstimate(input)),after=pick(calcEstimate(next));
  return { before, after, costDelta:round2(after.cost-before.cost), profitDelta:round2(after.profit-before.profit), selectedIntoBase:scope.commercialClass==="BASE" || (input.includedOptionalScopeIds??[]).includes(scopeId) };
}

const one=<T>(r:{data:T;error:unknown}):NonNullable<T>=>{
  if(r.error) throw new Error("Catalog query failed.");
  if(r.data==null) throw new Error("Catalog record unavailable.");
  return r.data;
};
export async function readCatalogQuote(db:BusinessOperationContext["supabase"],kind:RateKind,id:string):Promise<CatalogQuote>{
  if(kind==="MATERIAL"){
    const r=one(await db.from("vendor_material_rates").select("*").eq("id",id).maybeSingle());
    const [m,v]=await Promise.all([db.from("materials").select("is_active").eq("id",r.material_id).maybeSingle(),db.from("vendors").select("is_active").eq("id",r.vendor_id).maybeSingle()]);
    return {id:r.id,kind,entityId:r.material_id,vendorId:r.vendor_id,unit:r.unit_code,rate:Number(r.cost_per_unit),burden:0,effective:r.effective_date,expires:r.expiration_date,current:r.is_current,active:one(m).is_active && one(v).is_active,method:null};
  }
  if(kind==="LABOR"){
    const r=one(await db.from("labor_rates").select("*").eq("id",id).maybeSingle());
    const c=one(await db.from("labor_classes").select("is_active").eq("id",r.labor_class_id).maybeSingle());
    return {id:r.id,kind,entityId:r.labor_class_id,vendorId:null,unit:r.unit_code,rate:Number(r.rate),burden:Number(r.burden_factor),effective:r.effective_date,expires:r.expiration_date,current:r.is_current,active:c.is_active,method:r.cost_method};
  }
  const r=one(await db.from("subcontractor_rates").select("*").eq("id",id).maybeSingle());
  const s=one(await db.from("subcontractors").select("status").eq("id",r.subcontractor_id).maybeSingle());
  return {id:r.id,kind,entityId:r.subcontractor_id,vendorId:null,unit:r.unit_code,rate:Number(r.rate),burden:0,effective:r.effective_date,expires:null,current:r.is_current,active:s.status==="ACTIVE",method:null};
}

export async function previewSelectedRate(db:BusinessOperationContext["supabase"],selection:RateSelection) {
  const permission=await db.rpc("can_write",{_module:"estimating"});
  if(permission.error || permission.data!==true) throw new Error("Estimating permission is required.");
  if(![selection.version_id,selection.scope_id,selection.line_id,selection.rate_id].every(id=>/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))) throw new Error("Choose valid saved record IDs.");
  const loaded=await loadReviewInput(db,selection.version_id);
  if(!loaded || isVersionLocked(loaded.version.status)) throw new Error("Choose an editable estimate version.");
  const scope=loaded.scopes.find(s=>s.id===selection.scope_id);
  const line=loaded.lines.find(l=>l.id===selection.line_id && l.scope_id===selection.scope_id);
  if(!scope || !line) throw new Error("The line does not belong to the selected scope and version.");
  const quote=await readCatalogQuote(db,selection.kind,selection.rate_id);
  const linked=selection.kind==="MATERIAL"?line.material_id:selection.kind==="LABOR"?line.labor_class_id:line.subcontractor_id;
  if(linked && linked!==quote.entityId) throw new Error("The rate belongs to a different material or trade.");
  const asOf=new Date().toISOString().slice(0,10);
  return {selection,asOf,versionRevision:loaded.version.updated_at,scopeRevision:scope.updated_at,lineRevision:line.updated_at,quote,reviewState:loaded.reviewState, ...compareSelectedRate(loaded.input,scope.id,line.id,quote,asOf), note:"Read-only preview at the saved selling price. Refresh before applying; human selection is required. Not approval or a saved rate."};
}
