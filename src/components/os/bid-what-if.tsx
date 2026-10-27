import { useState } from "react";
import { FlaskConical } from "lucide-react";

import { OsCard } from "@/components/os/os-ui";
import { OsButton, OsInput } from "@/components/os/os-form";
import { runScenario } from "@/lib/estimating/scenarios";
import type { EstimateInput } from "@/lib/estimating/types";

const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const signed = (n: number) => `${n > 0 ? "+" : ""}${money(n)}`;
const num = (v: string) => (v.trim() === "" ? undefined : Number(v));

/** Try price changes on the shared engine. Nothing here is saved. */
export function BidWhatIf({ input }: { input: EstimateInput }) {
  const [mat, setMat] = useState("");
  const [lab, setLab] = useState("");
  const [sub, setSub] = useState("");
  const [qty, setQty] = useState("");
  const [markup, setMarkup] = useState("");
  const ratePct = { MATERIAL: num(mat) ?? 0, LABOR: num(lab) ?? 0, SUBCONTRACT: num(sub) ?? 0 };
  const markupPercent = num(markup);
  const r = runScenario(input, { ratePct, quantityPct: num(qty) ?? 0, markupPercent });
  const field = (label: string, value: string, set: (v: string) => void, hint: string) => (
    <label className="block text-xs text-muted-foreground">
      {label}
      <OsInput inputMode="decimal" aria-label={label} placeholder={hint} value={value} onChange={(e) => set(e.target.value)} className="mt-1" />
    </label>
  );
  const row = (label: string, a: number, b: number, d?: number) => (
    <div className="grid grid-cols-[1fr_auto_auto_auto] gap-3 py-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular-nums">{money(a)}</span>
      <span className="tabular-nums font-medium">{money(b)}</span>
      <span className={`w-28 text-right tabular-nums ${d && d < 0 ? "text-destructive" : d ? "text-accent" : "text-muted-foreground"}`}>{d === undefined ? "" : signed(d)}</span>
    </div>
  );
  return (
    <OsCard className="mb-5">
      <details>
        <summary className="flex cursor-pointer items-center gap-2 font-semibold">
          <FlaskConical className="size-4 text-accent" /> What-if pricing
          <span className="text-xs font-normal text-muted-foreground">· try changes, nothing is saved</span>
        </summary>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {field("Materials ±%", mat, setMat, "e.g. 10")}
          {field("Labor ±%", lab, setLab, "e.g. 5")}
          {field("Subcontract ±%", sub, setSub, "e.g. -5")}
          {field("Quantities ±%", qty, setQty, "e.g. 10")}
          {field("Price at markup %", markup, setMarkup, "keep price")}
        </div>
        <div className="mt-4 border-t border-[var(--os-border)] pt-3">
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-3 pb-1 text-xs uppercase tracking-wide text-muted-foreground">
            <span /> <span>Saved</span> <span>What-if</span> <span className="w-28 text-right">Change</span>
          </div>
          {row("Projected cost", r.base.projectedCost, r.scenario.projectedCost, r.costDelta)}
          {row("Selling price", r.base.sellingPrice, r.scenario.sellingPrice, r.priceDelta)}
          {row("Projected profit", r.base.projectedProfit, r.scenario.projectedProfit, r.profitDelta)}
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-3 py-1 text-sm">
            <span className="text-muted-foreground">Margin</span>
            <span className="tabular-nums">{r.base.marginPercent.toFixed(2)}%</span>
            <span className="tabular-nums font-medium">{r.scenario.marginPercent.toFixed(2)}%</span>
            <span className="w-28" />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">Calculated by DPG's pricing engine. To keep a change, edit the lines or price and save.</p>
          <OsButton variant="ghost" onClick={() => { setMat(""); setLab(""); setSub(""); setQty(""); setMarkup(""); }}>Reset</OsButton>
        </div>
      </details>
    </OsCard>
  );
}
