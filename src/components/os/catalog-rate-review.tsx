import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { previewSelectedRate, type RateKind } from "@/lib/estimating/rate-preview";
import { OsButton, OsDialog, OsInput } from "./os-form";

type Props = { versionId:string; scopeId:string; lineId:string; kind:RateKind; onClose:()=>void; onApplied:()=>void };
const money = (n:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n);

export function CatalogRateReview({versionId,scopeId,lineId,kind,onClose,onApplied}:Props) {
  const [rateId,setRateId]=useState("");
  const [preview,setPreview]=useState<Awaited<ReturnType<typeof previewSelectedRate>>|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function review(){
    setBusy(true);setError("");setPreview(null);
    try {setPreview(await previewSelectedRate(supabase,{version_id:versionId,scope_id:scopeId,line_id:lineId,kind,rate_id:rateId.trim()}));}
    catch(e){setError(e instanceof Error?e.message:"Unable to review the rate.");}
    finally{setBusy(false);}
  }
  async function apply(){
    if(!preview||busy)return;
    setBusy(true);setError("");
    try {
      const {error:failure}=await supabase.rpc("apply_reviewed_catalog_rate",{
        _version_id:preview.selection.version_id,_scope_id:preview.selection.scope_id,_line_id:preview.selection.line_id,
        _version_revision:preview.versionRevision,_scope_revision:preview.scopeRevision,_line_revision:preview.lineRevision,
        _quote:preview.quote as unknown as NonNullable<Json>,_review_state:preview.reviewState as unknown as NonNullable<Json>,
      });
      if(failure)throw new Error(failure.message);
      onApplied();onClose();
    }catch(e){setError(e instanceof Error?e.message:"Rate not applied.");setPreview(null);}
    finally{setBusy(false);}
  }
  return <OsDialog title="Review and apply catalog rate" onClose={()=>{if(!busy)onClose();}}>
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Use the saved {kind.toLowerCase()} rate ID from Ask DPG's catalog lookup. The rate must match this line's unit and existing material or trade.</p>
      <OsInput label="Saved rate ID" value={rateId} disabled={busy} onChange={e=>{setRateId(e.target.value);setPreview(null);setError("");}}/>
      <OsButton disabled={busy||!rateId.trim()} onClick={()=>void review()}>{busy?"Checking…":"Preview current rate"}</OsButton>
      {preview&&<div className="space-y-3 rounded-lg border p-3 text-sm">
        <p><strong>{money(preview.quote.rate)} / {preview.quote.unit}</strong> · effective {preview.quote.effective}{preview.quote.expires?" · expires "+preview.quote.expires:""}</p>
        {kind==="LABOR"&&<p>Labor burden: {preview.quote.burden*100}%</p>}
        <p className="break-all text-xs text-muted-foreground">Source: {preview.quote.id}</p>
        <p>Projected cost: {money(preview.before.cost)} → {money(preview.after.cost)}</p>
        <p>Projected profit: {money(preview.before.profit)} → {money(preview.after.profit)}</p>
        <p>Saved selling price: {money(preview.before.price)} (unchanged)</p>
        {!preview.selectedIntoBase&&<p>This optional or alternate scope is not selected into the saved estimate.</p>}
        <p className="text-xs text-muted-foreground">Applying changes only this saved cost line. The database rejects changed versions, calculation inputs or source rates. Approval does not finalize the proposal.</p>
        <OsButton disabled={busy} onClick={()=>void apply()}>Confirm and apply rate</OsButton>
      </div>}
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  </OsDialog>;
}
