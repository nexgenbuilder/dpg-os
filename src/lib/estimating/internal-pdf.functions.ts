import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Internal estimate PDF, generated on demand for estimators. Not stored and never attached to proposals. */
export const internalEstimatePdf = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ versionId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: allowed } = await sb.rpc("can_write", { _module: "estimating" });
    if (!allowed) throw new Error("Only people who can edit estimates can download the internal estimate.");
    const { data: version } = await sb.from("estimate_versions").select("*").eq("id", data.versionId).maybeSingle();
    if (!version) throw new Error("That version was not found.");
    const [{ data: est }, { data: scopes }, { data: apps }, { data: qs }, { data: me }] = await Promise.all([
      sb.from("estimates").select("name, estimate_code").eq("id", version.estimate_id).maybeSingle(),
      sb.from("estimate_scopes").select("*").eq("version_id", data.versionId).order("sort_order"),
      sb.from("estimate_factor_applications").select("*").eq("version_id", data.versionId).order("sort_order"),
      sb.from("estimate_open_questions").select("question, blocks_pricing").eq("version_id", data.versionId).eq("status", "OPEN"),
      sb.from("profiles").select("full_name").eq("id", context.userId).maybeSingle(),
    ]);
    const ids = (scopes ?? []).map((s) => s.id);
    const { data: lines } = ids.length ? await sb.from("estimate_cost_lines").select("*").in("scope_id", ids).order("sort_order") : { data: [] };
    const { buildEstimateInput } = await import("./input");
    const { calcEstimate } = await import("./calc");
    const { renderInternalEstimatePdf } = await import("./internal-pdf");
    const included = (scopes ?? []).filter((s) => s.is_selected).map((s) => s.id);
    const result = calcEstimate(buildEstimateInput((scopes ?? []) as never, (lines ?? []) as never, (apps ?? []) as never, Number(version.selling_price) || 0, included));
    const bytes = await renderInternalEstimatePdf({
      estimateName: est?.name ?? "Estimate",
      estimateCode: est?.estimate_code ?? "",
      versionNumber: version.version_number,
      status: version.status,
      preparedBy: (me as { full_name?: string } | null)?.full_name ?? "DPG",
      generatedAt: new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC",
      result,
      basisByLine: Object.fromEntries((lines ?? []).map((l) => [l.id, { basis: l.basis, source: l.basis_source_ref }])),
      openQuestions: (qs ?? []).map((q) => ({ question: q.question, blocksPricing: q.blocks_pricing })),
    });
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { base64: btoa(bin), filename: `INTERNAL-${est?.estimate_code ?? "estimate"}-v${version.version_number}.pdf` };
  });
