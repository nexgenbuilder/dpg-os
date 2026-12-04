import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { previewSavedChange } from "@/lib/construction-planning-data";
import { budgetMoney } from "@/lib/change-orders";
import { OsDialog, OsButton } from "./os-form";
import { OsField } from "./os-ui";

export function ChangeImpactReview({projectId,code,onClose}:{projectId:string;code:string;onClose:()=>void}){
  const q=useQuery({queryKey:["os-project",projectId,"change-impact",code],queryFn:()=>previewSavedChange(supabase,projectId,code),staleTime:0,gcTime:0,retry:false});
  const b=q.data;
  return <OsDialog title={"Budget scenario · "+code} onClose={onClose}>
    {q.isPending?<p>Reviewing saved project costs…</p>:q.error?<p role="alert" className="text-destructive text-sm">{q.error.message}</p>:b?<div className="space-y-4">
      <p className="text-sm text-muted-foreground">Hypothetical approval of this pending request. No budget is changed.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <OsField label="Current contract" value={budgetMoney(b.before.currentContract)}/>
        <OsField label="Contract if approved" value={budgetMoney(b.ifApproved.currentContract)}/>
        <OsField label="Current forecast cost" value={budgetMoney(b.before.forecastCost)}/>
        <OsField label="Forecast if approved" value={budgetMoney(b.ifApproved.forecastCost)}/>
        <OsField label="Current projected profit" value={budgetMoney(b.before.projectedProfit)}/>
        <OsField label="Projected profit if approved" value={budgetMoney(b.ifApproved.projectedProfit)}/>
        <OsField label="Recorded project cost" value={budgetMoney(b.recordedCost)}/>
        <OsField label="Projected profit change" value={budgetMoney(b.projectedProfitChange)}/>
      </div>
      {b.ifApproved.missingCostCount>0&&<p className="text-sm text-accent">One or more approved costs would remain unknown. Profit is unavailable.</p>}
      <p className="text-xs text-muted-foreground">Saved change revision {b.selected.revision}. Use Review approval and enter actual customer approval evidence to update the project budget.</p>
      <OsButton variant="ghost" onClick={()=>void q.refetch()} disabled={q.isFetching}>Refresh scenario</OsButton>
    </div>:null}
    <div className="mt-4 flex justify-end"><OsButton onClick={onClose}>Close review</OsButton></div>
  </OsDialog>;
}
