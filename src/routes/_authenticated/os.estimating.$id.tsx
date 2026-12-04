import { CatalogRateReview } from "@/components/os/catalog-rate-review";
import type { RateKind } from "@/lib/estimating/rate-preview";
import { TeamChatButton } from "@/components/os/team-chat-button";
import { EstimateAward } from "@/components/os/estimate-award";
import { BidStudioProgress } from "@/components/os/bid-studio-progress";
import { BidSessionPanel } from "@/components/os/bid-session-panel";
import { BidAiChangesCard, useBidAiChanges } from "@/components/os/bid-ai-changes";
import { BidOpenQuestions } from "@/components/os/bid-open-questions";
import { BidDocuments } from "@/components/os/bid-documents";
import { BidWhatIf } from "@/components/os/bid-what-if";
import { InternalPdfButton } from "@/components/os/internal-pdf-button";
import { RecordMediaPanel } from "@/components/os/record-media-panel";
import { BASIS, BASIS_LABELS, basisError, basisOf, basisSummary } from "@/lib/estimating/bid-changes";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { useCanWrite } from "@/lib/os-permissions";
import { OsActionButton, OsActions, OsConfirmAction } from "@/components/os/os-actions";
import logoAsset from "@/assets/dpg-logo-black.png.asset.json";
import { snapshotProposalBranding } from "@/lib/estimating/proposal";
import { useOsSession } from "@/lib/os-session";
import {
  buildEstimateInput,
  useEstimate,
  useEstimatingCatalog,
  useVersionDetail,
} from "@/lib/estimating/data";
import {
  calcEstimate,
  calcLine,
  calcScope,
  compareTargets,
  isScopePriced,
  priceFromMargin,
  priceFromMarkup,
} from "@/lib/estimating/calc";
import {
  COMMERCIAL_CLASS_LABELS,
  COMMERCIAL_CLASSES,
  EXECUTION_METHOD_LABELS,
  EXECUTION_METHODS,
  isVersionLocked,
  LINE_TYPE_LABELS,
  LINE_TYPES,
  RESPONSIBILITIES,
  VERSION_STATUS_LABELS,
  type CommercialClass,
  type LineType,
} from "@/lib/estimating/types";
import { OsCard, OsEmpty, OsPageHeader, OsPill } from "@/components/os/os-ui";
import {
  OsButton,
  OsDialog,
  OsInput,
  OsSelect,
  OsTextarea,
  OsTable,
} from "@/components/os/os-form";
import { EstimateVersionHistory, ProposalLink } from "@/components/os/estimate-version-history";

export const Route = createFileRoute("/_authenticated/os/estimating/$id")({
  staticData: { sitemap: false },
  validateSearch: (search: Record<string, unknown>): { version?: string | undefined; bid?: boolean | undefined; view?: "estimate" | "chat" | undefined } => ({
    version: typeof search["version"] === "string" ? search["version"] : undefined,
    view: search["view"] === "chat" || search["view"] === "estimate" ? search["view"] : undefined,
    bid: search["bid"] === true || search["bid"] === "true" ? true : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Bid development — DPG OS" },
      { name: "description", content: "Develop DPG construction bids, review pricing and prepare proposals in one workspace." },
      { property: "og:title", content: "Bid development — DPG OS" },
      { property: "og:description", content: "Develop DPG construction bids, review pricing and prepare proposals in one workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: BidWorkspace,
});

function money2(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(value);
}

function BidWorkspace() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [bidDocked, setBidDocked] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const { data: session } = useOsSession();
  const { data: catalog, error: catalogError, isLoading: catalogLoading } = useEstimatingCatalog();
  const { data: estimateData, isLoading, error: estimateError } = useEstimate(id);

  const versions = useMemo(() => estimateData?.versions ?? [], [estimateData?.versions]);
  const [versionId, setVersionId] = useState<string | undefined>(search.version);
  useEffect(() => {
    if (search.version) setVersionId(search.version);
  }, [search.version]);
  useEffect(() => {
    const firstVersion = versions[0];
    if (!versionId && firstVersion) setVersionId(firstVersion.id);
  }, [versions, versionId]);

  const version = versions.find((v) => v.id === versionId) ?? versions[0];
  const { data: canWrite = false } = useCanWrite("estimating");
  const versionLocked = !version || isVersionLocked(version.status);
  const locked = versionLocked || !canWrite;
  const {
    data: detail,
    isLoading: detailLoading,
    error: detailError,
  } = useVersionDetail(version?.id);

  const aiChanges = useBidAiChanges(version?.id);
  const recentAi = (aiChanges.data ?? []).filter((c) => Date.now() - new Date(c.at).getTime() < 86_400_000);
  const mobileView = search.view ?? "estimate";
  const setMobileView = (view: "estimate" | "chat") =>
    void navigate({ to: ".", search: (prev) => ({ ...prev, view }), replace: true });
  const includedOptional = (detail?.scopes ?? [])
    .filter((scope) => scope.is_selected)
    .map((scope) => scope.id);
  const [priceInput, setPriceInput] = useState("");
  const [expanded, setExpanded] = useState<string[]>([]);
  const [dialog, setDialog] = useState<
    | null
    | { kind: "scope" }
    | { kind: "line"; scopeId: string }
    | { kind: "factor"; scopeId?: string; lineId?: string }
    | { kind: "revision" }
  >(null);
  const [rateReview,setRateReview]=useState<{versionId:string;scopeId:string;lineId:string;kind:RateKind}|null>(null);
  const [showMath, setShowMath] = useState(false);
  const [editScopeId, setEditScopeId] = useState<string | null>(null);
  const [removal, setRemoval] = useState<{
    kind: "line" | "scope" | "factor";
    id: string;
    name: string;
    versionId: string;
  } | null>(null);

  const selectedVersionId = version?.id;
  const persistedPrice = version?.selling_price;
  useEffect(() => {
    if (selectedVersionId) setPriceInput(String(Number(persistedPrice) || ""));
  }, [selectedVersionId, persistedPrice]);

  const input = useMemo(
    () =>
      buildEstimateInput(
        detail?.scopes ?? [],
        detail?.lines ?? [],
        (detail?.factorApps ?? []) as never,
        Number(priceInput) || 0,
      ),
    [detail, priceInput],
  );

  const result = useMemo(() => calcEstimate(input), [input]);
  const targets = compareTargets(
    result,
    catalog?.targets ?? { materials: 33.33, labor: 33.33, profit: 33.33 },
  );

  const refresh = () => {
    client.invalidateQueries({ queryKey: ["estimate-version", version?.id] });
    client.invalidateQueries({ queryKey: ["estimate", id] });
    client.invalidateQueries({ queryKey: ["os-estimates"] });
    client.invalidateQueries({ queryKey: ["proposal-source", version?.id] });
  };

  const savePricing = useMutation({
    mutationFn: async () => {
      if (!version || !detail || detailError || locked)
        throw new Error("Load an editable version before saving pricing.");
      if (!Number.isFinite(Number(priceInput)) || Number(priceInput) < 0)
        throw new Error("Enter a non-negative selling price.");
      const { error } = await supabase
        .from("estimate_versions")
        .update({
          selling_price: Number(priceInput) || 0,
          projected_cost: result.projectedCost,
          projected_profit: result.projectedProfit,
          projected_margin: result.marginPercent,
          projected_markup: result.markupPercent,
        })
        .eq("id", version.id)
        .select("id")
        .single();
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const setStatus = useMutation({
    mutationFn: async (status: string) => {
      if (!version || !canWrite)
        throw new Error("You do not have permission to change this estimate.");
      if (!detail || detailError)
        throw new Error("Load the complete estimate before changing status.");
      if (
        status === "APPROVED" &&
        (result.sellingPrice <= 0 || !Number.isFinite(result.sellingPrice))
      )
        throw new Error("Approval requires a positive selling price.");
      const patch: Record<string, unknown> = { status };
      if (!locked)
        Object.assign(patch, {
          selling_price: result.sellingPrice,
          projected_cost: result.projectedCost,
          projected_profit: result.projectedProfit,
          projected_margin: result.marginPercent,
          projected_markup: result.markupPercent,
        });
      if (status === "APPROVED") {
        patch["approved_at"] = new Date().toISOString();
        patch["approved_by"] = session?.userId ?? null;
        patch["locked_at"] = new Date().toISOString();
        // Freeze the customer-facing branding so reprints match what the customer received.
        patch["proposal_branding"] = snapshotProposalBranding(
          catalog?.branding ?? {},
          logoAsset.url,
        );
      }
      if (status === "SENT") patch["sent_at"] = new Date().toISOString();
      if (status === "ACCEPTED") patch["accepted_at"] = new Date().toISOString();
      const { error } = await supabase
        .from("estimate_versions")
        .update(patch as never)
        .eq("id", version.id)
        .select("id")
        .single();
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const [revisionReason, setRevisionReason] = useState("");
  const createRevision = useMutation({
    mutationFn: async () => {
      if (!version || !detail || !canWrite)
        throw new Error("Load the estimate with editing permission before creating a revision.");
      if (!revisionReason.trim()) throw new Error("Enter a revision reason.");
      if (!locked) await savePricing.mutateAsync();
      const { data: newVersionId, error } = await supabase.rpc("clone_estimate_revision", {
        _source_version_id: version.id,
        _revision_reason: revisionReason.trim(),
      });
      if (error) throw error;
      return newVersionId;
    },
    onSuccess: (newId) => {
      setDialog(null);
      setRevisionReason("");
      client.invalidateQueries({ queryKey: ["estimate", id] });
      if (newId) setVersionId(newId);
    },
  });

  // ---- scope / line / factor creation ----
  const [scopeForm, setScopeForm] = useState({
    name: "",
    quantity: "0",
    unit_code: "SQFT",
    execution_method: "SELF_PERFORM",
    commercial_class: "BASE",
    customer_description: "",
  });
  const addScope = useMutation({
    mutationFn: async () => {
      if (!version || locked) throw new Error("This version cannot be edited.");
      if (
        !scopeForm.name.trim() ||
        !Number.isFinite(Number(scopeForm.quantity)) ||
        Number(scopeForm.quantity) < 0
      )
        throw new Error("Enter a scope name and a non-negative quantity.");
      const payload = {
        name: scopeForm.name.trim(),
        quantity: Number(scopeForm.quantity),
        unit_code: scopeForm.unit_code,
        execution_method: scopeForm.execution_method,
        commercial_class: scopeForm.commercial_class,
        customer_description: scopeForm.customer_description || null,
      };
      const { error } = editScopeId
        ? await supabase
            .from("estimate_scopes")
            .update(payload)
            .eq("id", editScopeId)
            .eq("version_id", version.id)
            .select("id")
            .single()
        : await supabase.from("estimate_scopes").insert({
            ...payload,
            version_id: version.id,
            sort_order: (detail?.scopes.length ?? 0) + 1,
          });
      if (error) throw error;
    },
    onSuccess: () => {
      setDialog(null);
      refresh();
    },
  });

  const emptyLine = {
    line_type: "MATERIAL" as LineType,
    responsibility: "DPG",
    description: "",
    material_id: "",
    vendor_id: "",
    labor_class_id: "",
    subcontractor_id: "",
    quantity: "0",
    unit_code: "SQFT",
    unit_cost: "0",
    waste_factor: "0",
    crew_size: "1",
    duration: "1",
    burden_factor: "0",
    allowance_amount: "0",
    notes: "",
    basis: "",
    basis_source_ref: "",
  };
  const [lineForm, setLineForm] = useState(emptyLine);
  const [editLineId, setEditLineId] = useState<string | null>(null);

  const addLine = useMutation({
    mutationFn: async (scopeId: string) => {
      if (locked) throw new Error("This version cannot be edited.");
      const material = (catalog?.materials ?? []).find((m) => m.id === lineForm.material_id);
      const laborClass = (catalog?.laborClasses ?? []).find(
        (l) => l.id === lineForm.labor_class_id,
      );
      for (const key of [
        "quantity",
        "unit_cost",
        "waste_factor",
        "crew_size",
        "duration",
        "burden_factor",
        "allowance_amount",
      ] as const) {
        if (!Number.isFinite(Number(lineForm[key])) || Number(lineForm[key]) < 0)
          throw new Error("Quantities, rates and factors must be non-negative numbers.");
      }
      const basisProblem = basisError(lineForm.basis, lineForm.basis_source_ref);
      if (basisProblem) throw new Error(basisProblem);
      const snapshot: Record<string, unknown> = {
        captured_at: new Date().toISOString(),
        unit_cost: Number(lineForm.unit_cost),
        unit_code: lineForm.unit_code,
        vendor_id: lineForm.vendor_id || null,
      };
      if (material)
        snapshot["material"] = {
          name: material.name,
          unit_cost: material.default_unit_cost,
          unit_code: material.default_unit_code,
        };
      if (laborClass)
        snapshot["labor_class"] = {
          name: laborClass.name,
          rate: laborClass.default_rate,
          unit_code: laborClass.default_unit_code,
        };

      const originalLine = detail?.lines.find((line) => line.id === editLineId);
      const sameRate =
        originalLine &&
        originalLine.line_type === lineForm.line_type &&
        Number(originalLine.unit_cost) === Number(lineForm.unit_cost) &&
        originalLine.unit_code === lineForm.unit_code &&
        (originalLine.material_id ?? "") === lineForm.material_id &&
        (originalLine.vendor_id ?? "") === lineForm.vendor_id &&
        (originalLine.labor_class_id ?? "") === lineForm.labor_class_id &&
        (originalLine.subcontractor_id ?? "") === lineForm.subcontractor_id &&
        Number(originalLine.burden_factor) === Number(lineForm.burden_factor) / 100 &&
        Number(originalLine.waste_factor) === Number(lineForm.waste_factor) / 100;
      const payload = {
        scope_id: scopeId,
        line_type: lineForm.line_type,
        responsibility: lineForm.responsibility,
        description: lineForm.description || material?.name || laborClass?.name || "Line item",
        material_id: lineForm.material_id || null,
        vendor_id: lineForm.vendor_id || null,
        labor_class_id: lineForm.labor_class_id || null,
        subcontractor_id: lineForm.subcontractor_id || null,
        quantity: Number(lineForm.quantity) || 0,
        unit_code: lineForm.unit_code,
        unit_cost: Number(lineForm.unit_cost) || 0,
        waste_factor: (Number(lineForm.waste_factor) || 0) / 100,
        crew_size: Number(lineForm.crew_size),
        duration: Number(lineForm.duration),
        burden_factor: (Number(lineForm.burden_factor) || 0) / 100,
        allowance_amount: Number(lineForm.allowance_amount) || 0,
        rate_snapshot: (sameRate ? originalLine.rate_snapshot : snapshot) as never,
        notes: lineForm.notes || null,
        basis: lineForm.basis || null,
        basis_source_ref: lineForm.basis_source_ref.trim() || null,
        sort_order: editLineId
          ? (detail?.lines.find((line) => line.id === editLineId)?.sort_order ?? 0)
          : (detail?.lines.filter((l) => l.scope_id === scopeId).length ?? 0) + 1,
      };
      const { error } = editLineId
        ? await supabase.from("estimate_cost_lines").update(payload).eq("id", editLineId)
        : await supabase.from("estimate_cost_lines").insert(payload);
      if (error) throw error;
    },
    onSuccess: () => {
      setDialog(null);
      setLineForm(emptyLine);
      setEditLineId(null);
      refresh();
    },
  });

  const deleteLine = useMutation({
    mutationFn: async (lineId: string) => {
      if (locked) throw new Error("This version cannot be edited.");
      const { error } = await supabase
        .from("estimate_cost_lines")
        .delete()
        .eq("id", lineId)
        .select("id")
        .single();
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const deleteScope = useMutation({
    mutationFn: async (scopeId: string) => {
      if (locked) throw new Error("This version cannot be edited.");
      const { error } = await supabase
        .from("estimate_scopes")
        .delete()
        .eq("id", scopeId)
        .select("id")
        .single();
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const updateScope = useMutation({
    mutationFn: async ({ scopeId, patch }: { scopeId: string; patch: Record<string, unknown> }) => {
      if (locked) throw new Error("This version cannot be edited.");
      const { error } = await supabase
        .from("estimate_scopes")
        .update(patch as never)
        .eq("id", scopeId)
        .select("id")
        .single();
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const [factorForm, setFactorForm] = useState({
    factor_id: "",
    name: "",
    factor_type: "PERCENTAGE",
    value: "0",
    calculation_mode: "ADDITIVE",
    applies_to: "PROJECT",
  });
  const addFactor = useMutation({
    mutationFn: async (target: { scopeId?: string | undefined; lineId?: string | undefined }) => {
      if (!version || locked) throw new Error("This version cannot be edited.");
      const preset = (catalog?.factors ?? []).find((f) => f.id === factorForm.factor_id);
      if (!Number.isFinite(Number(factorForm.value)) || Number(factorForm.value) < 0)
        throw new Error("Enter a non-negative factor value.");
      if (
        (preset?.factor_type ?? factorForm.factor_type) === "UNIT_BASED" &&
        !target.scopeId &&
        !target.lineId
      )
        throw new Error("Per-unit factors need a scope or cost line quantity.");
      const { error } = await supabase.from("estimate_factor_applications").insert({
        version_id: version.id,
        scope_id: target.scopeId ?? null,
        cost_line_id: target.lineId ?? null,
        factor_id: preset?.id ?? null,
        name: preset?.name ?? factorForm.name,
        factor_type: preset?.factor_type ?? factorForm.factor_type,
        value: Number(factorForm.value),
        calculation_mode: preset?.calculation_mode ?? factorForm.calculation_mode,
        applies_to: target.lineId ? "LINE" : target.scopeId ? "SCOPE" : "PROJECT",
        sort_order: (detail?.factorApps.length ?? 0) + 1,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setDialog(null);
      refresh();
    },
  });

  const deleteFactor = useMutation({
    mutationFn: async (factorAppId: string) => {
      if (locked) throw new Error("This version cannot be edited.");
      const { error } = await supabase
        .from("estimate_factor_applications")
        .delete()
        .eq("id", factorAppId)
        .select("id")
        .single();
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const confirmRemoval = useMutation({
    mutationFn: async () => {
      if (!removal || removal.versionId !== version?.id || locked || !detail)
        throw new Error("Reopen this action on an editable version.");
      if (removal.kind === "line") await deleteLine.mutateAsync(removal.id);
      else if (removal.kind === "scope") await deleteScope.mutateAsync(removal.id);
      else await deleteFactor.mutateAsync(removal.id);
    },
    onSuccess: () => setRemoval(null),
  });
  const askRemove = (kind: "line" | "scope" | "factor", recordId: string, name: string) => {
    if (!version || locked) return;
    confirmRemoval.reset();
    setRemoval({ kind, id: recordId, name, versionId: version.id });
  };

  if (estimateError || detailError || catalogError)
    return (
      <OsCard>
        <OsEmpty
          message={
            (estimateError ?? detailError ?? catalogError)?.message ?? "Unable to load estimate."
          }
        />
      </OsCard>
    );
  if (isLoading || detailLoading || catalogLoading)
    return (
      <OsCard>
        <OsEmpty message="Loading estimate…" />
      </OsCard>
    );
  const estimate = estimateData?.estimate;
  if (!estimate)
    return (
      <OsCard>
        <OsEmpty message="Estimate not found." />
      </OsCard>
    );

  const contact = estimate.contact as { first_name: string; last_name: string } | null;
  const company = estimate.company as { name: string } | null;
  const property = estimate.property as { address: string; city: string | null } | null;
  const opportunity = estimate.opportunity as {
    id: string;
    name: string;
    opportunity_code: string;
  } | null;

  const scopeResults = new Map(input.scopes.map((s) => [s.id, calcScope(s)]));
  const projectFactorApps = (detail?.factorApps ?? []).filter(
    (f) => !f.scope_id && !f.cost_line_id,
  );

  return (
    <div id="bid-discovery" tabIndex={-1} className={`outline-none transition-[padding] ${bidDocked ? "xl:pr-[440px]" : ""}`}>
      <OsPageHeader
        eyebrow={`Bid development · ${estimate.estimate_code}`}
        title={estimate.name}
        subtitle={[
          contact ? `${contact.first_name} ${contact.last_name}` : company?.name,
          property ? [property.address, property.city].filter(Boolean).join(", ") : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <div className="flex flex-wrap gap-2">
            <TeamChatButton type="estimate" id={estimate.id} label={`${estimate.name} (${estimate.estimate_code})`} />
            <OsButton variant="ghost" onClick={() => setShowMath((v) => !v)}>
              {showMath ? "Hide math" : "Show math"}
            </OsButton>
            {canWrite && version ? <InternalPdfButton versionId={version.id} /> : null}
            {canWrite ? (
              <OsButton variant="ghost" onClick={() => setDialog({ kind: "revision" })}>
                New revision
              </OsButton>
            ) : null}
            {!locked ? (
              <OsButton
                onClick={() => {
                  setEditScopeId(null);
                  addScope.reset();
                  setScopeForm({
                    name: "",
                    quantity: "0",
                    unit_code: "SQFT",
                    execution_method: "SELF_PERFORM",
                    commercial_class: "BASE",
                    customer_description: "",
                  });
                  setDialog({ kind: "scope" });
                }}
              >
                Add scope
              </OsButton>
            ) : null}
          </div>
        }
      />

      {opportunity ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Linked opportunity:{" "}
          <Link
            to="/os/opportunities/$id"
            params={{ id: opportunity.id }}
            className="text-accent hover:underline"
          >
            {opportunity.opportunity_code} — {opportunity.name}
          </Link>
        </p>
      ) : null}

      {[setStatus.error, updateScope.error, deleteScope.error, deleteLine.error, deleteFactor.error]
        .filter(Boolean)
        .map((error, index) => (
          <p key={index} role="alert" className="mb-3 text-sm text-destructive">
            {(error as Error).message}
          </p>
        ))}
      {/* Version bar */}
      {version ? <BidSessionPanel key={version.id} versionId={version.id} versionNumber={version.version_number} name={estimate.name} locked={versionLocked} initiallyOpen={Boolean(search.bid) || mobileView === "chat"} onDockChange={(d) => { setBidDocked(d); setHasSession(d); }} mobileView={mobileView} onMobileView={setMobileView} /> : null}
      <div className={hasSession && mobileView === "chat" ? "hidden xl:block" : ""}>
      {version ? <BidAiChangesCard changes={aiChanges.data ?? []} scopeNames={new Map((detail?.scopes ?? []).map((sc) => [sc.id, sc.name]))} /> : null}
      {version ? <BidOpenQuestions versionId={version.id} canWrite={canWrite && ["DRAFT", "IN_REVIEW"].includes(version.status)} scopeNames={new Map((detail?.scopes ?? []).map((sc) => [sc.id, sc.name]))} /> : null}
      {version && canWrite ? <BidDocuments estimateId={version.estimate_id} /> : null}
      {version && canWrite ? <BidWhatIf input={input} /> : null}
      {detail && detail.lines.length ? (() => { const b = basisSummary(detail.lines); return (
        <p className="mb-4 text-xs text-muted-foreground">
          Line basis: {b.VERIFIED} verified · {b.ESTIMATED} estimated · {b.ASSUMPTION} assumption{b.ASSUMPTION === 1 ? "" : "s"} · <span className={b.UNKNOWN ? "text-accent" : ""}>{b.UNKNOWN} unknown</span>
        </p>); })() : null}
      {version && detail ? (
        <BidStudioProgress
          status={version.status}
          scopeCount={detail.scopes.length}
          lineCount={detail.lines.length}
          sellingPrice={Number(version.selling_price)}
          estimateId={id}
          versionId={version.id}
          onStep={(stage) => {
            if (stage === "Proposal") {
              void navigate({ to: "/os/proposal/$versionId", params: { versionId: version.id } });
              return;
            }
            const target = stage === "Discovery" ? "bid-discovery" : stage === "Scope" ? "bid-scopes" : stage === "Pricing" ? "bid-pricing" : "bid-review";
            document.getElementById(target)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
            document.getElementById(target)?.focus({ preventScroll: true });
          }}
        />
      ) : null}
      <div id="bid-review" tabIndex={-1} className="scroll-mt-5 outline-none">
      <OsCard className="mb-5">
        <div className="flex flex-wrap items-end gap-3">
          <OsSelect
            label="Version"
            value={version?.id ?? ""}
            onChange={(e) => setVersionId(e.target.value)}
            className="w-56"
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                v{v.version_number} —{" "}
                {VERSION_STATUS_LABELS[v.status as keyof typeof VERSION_STATUS_LABELS] ?? v.status}
              </option>
            ))}
          </OsSelect>
          <div className="pb-1">
            <OsPill
              label={versionLocked ? "Locked" : canWrite ? "Editable" : "View only"}
              tone={versionLocked ? "muted" : canWrite ? "good" : "muted"}
            />
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            {version ? <ProposalLink version={version} /> : null}
            {version && estimateData?.estimate ? (
              <EstimateAward
                version={version}
                opportunityId={estimateData.estimate.opportunity_id}
                propertyId={estimateData.estimate.property_id}
              />
            ) : null}
            {canWrite && version?.status === "DRAFT" ? (
              <OsButton
                variant="ghost"
                disabled={setStatus.isPending}
                onClick={() => setStatus.mutate("IN_REVIEW")}
              >
                Send to internal review
              </OsButton>
            ) : null}
            {canWrite && version?.status === "IN_REVIEW" ? (
              <OsButton disabled={setStatus.isPending} onClick={() => setStatus.mutate("APPROVED")}>
                Approve for proposal
              </OsButton>
            ) : null}
            {canWrite && version?.status === "APPROVED" ? (
              <OsButton disabled={setStatus.isPending} onClick={() => setStatus.mutate("SENT")}>
                Mark as sent
              </OsButton>
            ) : null}
            {canWrite && version?.status === "SENT" ? (
              <>
                <OsButton
                  disabled={setStatus.isPending}
                  onClick={() => setStatus.mutate("ACCEPTED")}
                >
                  Mark accepted
                </OsButton>
                <OsButton
                  variant="danger"
                  disabled={setStatus.isPending}
                  onClick={() => setStatus.mutate("REJECTED")}
                >
                  Mark rejected
                </OsButton>
              </>
            ) : null}
          </div>
        </div>
        {version?.revision_reason ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Revision reason: {version.revision_reason}
          </p>
        ) : null}
        {locked ? (
          <p className="mt-3 text-sm text-muted-foreground">
            {versionLocked
              ? "This version is locked. Create a revision to change pricing; the approved version stays intact."
              : "You have view-only access to this estimate."}
          </p>
        ) : null}
      </OsCard>
      </div>

      <EstimateVersionHistory
        versions={versions}
        currentVersionId={version?.id}
        onOpenVersion={setVersionId}
        canRestore={canWrite}
      />

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        {/* Scopes */}
        <div id="bid-scopes" tabIndex={-1} className="scroll-mt-5 space-y-4 outline-none">
          {(detail?.scopes ?? []).length === 0 ? (
            <OsCard>
              <OsEmpty message="No scopes yet. Add the first scope of work." />
            </OsCard>
          ) : null}

          {(detail?.scopes ?? []).map((scope) => {
            const res = scopeResults.get(scope.id);
            const lines = (detail?.lines ?? []).filter((l) => l.scope_id === scope.id);
            const scopeFactorApps = (detail?.factorApps ?? []).filter(
              (f) => f.scope_id === scope.id && !f.cost_line_id,
            );
            const isOpen = expanded.includes(scope.id);
            const priced = res ? isScopePriced(res.scope, includedOptional) : false;
            const aiChange = recentAi.find((c) => c.scopeId === scope.id);
            return (
              <OsCard key={scope.id} className={aiChange ? "ring-1 ring-accent/60" : ""}>
                {aiChange ? (
                  <p className="mb-2 text-xs text-accent">
                    Changed by Ask DPG · {aiChange.kind}
                    {aiChange.changes[0] ? ` · ${aiChange.changes[0].field} was ${aiChange.changes[0].before}` : ""}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">{scope.name}</h2>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <OsPill
                        label={
                          COMMERCIAL_CLASS_LABELS[scope.commercial_class as CommercialClass] ??
                          scope.commercial_class
                        }
                        tone={scope.commercial_class === "BASE" ? "accent" : "muted"}
                      />
                      <OsPill
                        label={
                          EXECUTION_METHOD_LABELS[
                            scope.execution_method as keyof typeof EXECUTION_METHOD_LABELS
                          ] ?? scope.execution_method
                        }
                      />
                      <span className="text-xs text-muted-foreground">
                        {Number(scope.quantity).toLocaleString()} {scope.unit_code}
                      </span>
                      {scope.commercial_class === "OPTIONAL" ||
                      scope.commercial_class === "ALTERNATE" ? (
                        <label className="flex items-center gap-2 text-xs text-muted-foreground">
                          <input
                            type="checkbox"
                            checked={includedOptional.includes(scope.id)}
                            disabled={locked || updateScope.isPending}
                            onChange={(e) =>
                              updateScope.mutate({
                                scopeId: scope.id,
                                patch: { is_selected: e.target.checked },
                              })
                            }
                          />
                          Include in price
                        </label>
                      ) : null}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                      DPG cost
                    </p>
                    <p
                      className={`display text-2xl ${priced ? "text-accent" : "text-muted-foreground"}`}
                    >
                      {money2(res?.dpgCost ?? 0)}
                    </p>
                    {res && res.nonDpgCost > 0 ? (
                      <p className="text-xs text-muted-foreground">
                        {money2(res.nonDpgCost)} carried by others
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <OsActionButton
                    action="open"
                    aria-expanded={isOpen}
                    aria-controls={`scope-${scope.id}`}
                    onClick={() =>
                      setExpanded((prev) =>
                        isOpen ? prev.filter((x) => x !== scope.id) : [...prev, scope.id],
                      )
                    }
                  >
                    {isOpen ? "Hide details" : "View scope"}
                  </OsActionButton>
                  {!locked ? (
                    <OsActionButton
                      action="edit"
                      onClick={() => {
                        setEditScopeId(scope.id);
                        addScope.reset();
                        setScopeForm({
                          name: scope.name,
                          quantity: String(scope.quantity),
                          unit_code: scope.unit_code,
                          execution_method: scope.execution_method,
                          commercial_class: scope.commercial_class,
                          customer_description: scope.customer_description ?? "",
                        });
                        setDialog({ kind: "scope" });
                      }}
                    >
                      Edit scope
                    </OsActionButton>
                  ) : null}
                </div>
                {isOpen ? (
                  <div
                    id={`scope-${scope.id}`}
                    className="mt-4 space-y-4 border-t border-[var(--os-border)] pt-4"
                  >
                    {scope.customer_description ? (
                      <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                        {scope.customer_description}
                      </p>
                    ) : null}

                    {/* Cost lines */}
                    <OsTable
                      head={[
                        "Line",
                        "Type",
                        "Responsibility",
                        "Quantity",
                        "Rate",
                        "Total",
                        "DPG cost",
                        "Actions",
                      ]}
                    >
                      {lines.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-2 py-4 text-sm text-muted-foreground">
                            No cost lines yet.
                          </td>
                        </tr>
                      ) : null}
                      {lines.map((line) => {
                        const lineInput = input.scopes
                          .find((s) => s.id === scope.id)
                          ?.lines.find((l) => l.id === line.id);
                        const lineResult = lineInput ? calcLine(lineInput) : null;
                        const lineFactors = (detail?.factorApps ?? []).filter(
                          (f) => f.cost_line_id === line.id,
                        );
                        return (
                          <tr
                            key={line.id}
                            className="border-b border-[var(--os-border)]/50 align-top last:border-0"
                          >
                            <td className="px-2 py-2.5">
                              <span className="text-foreground">{line.description}</span>
                              <span
                                title={line.basis_source_ref ?? undefined}
                                className={`ml-2 inline-block rounded border px-1.5 text-[10px] uppercase tracking-wide ${basisOf(line.basis) === "VERIFIED" ? "border-accent/50 text-accent" : basisOf(line.basis) === "UNKNOWN" ? "border-dashed border-[var(--os-border)] text-muted-foreground" : "border-[var(--os-border)] text-muted-foreground"}`}
                              >
                                {BASIS_LABELS[basisOf(line.basis)]}
                              </span>
                              {lineFactors.length ? (
                                <div className="mt-1 flex flex-wrap gap-1">
                                  {lineFactors.map((f) => (
                                    <span
                                      key={f.id}
                                      className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-[var(--os-border)] px-2 py-1 text-xs text-accent"
                                    >
                                      {f.name}{" "}
                                      {f.factor_type === "PERCENTAGE"
                                        ? `${f.value}%`
                                        : money2(Number(f.value))}
                                      {!locked ? (
                                        <OsActionButton
                                          action="delete"
                                          aria-label={`Remove factor ${f.name}`}
                                          onClick={() => askRemove("factor", f.id, f.name)}
                                        >
                                          Remove
                                        </OsActionButton>
                                      ) : null}
                                    </span>
                                  ))}
                                </div>
                              ) : null}
                              {showMath && lineResult ? (
                                <p className="mt-1 text-[11px] text-muted-foreground">
                                  {lineResult.formula}
                                </p>
                              ) : null}
                            </td>
                            <td className="px-2 py-2.5">
                              <OsPill
                                label={
                                  LINE_TYPE_LABELS[line.line_type as LineType] ?? line.line_type
                                }
                              />
                            </td>
                            <td className="px-2 py-2.5 text-muted-foreground">
                              {line.responsibility}
                            </td>
                            <td className="px-2 py-2.5 text-muted-foreground">
                              {line.line_type === "LABOR"
                                ? `${line.crew_size} × ${line.duration}`
                                : line.line_type === "ALLOWANCE"
                                  ? "—"
                                  : `${Number(lineResult?.adjustedQuantity ?? line.quantity).toLocaleString()} ${line.unit_code}`}
                            </td>
                            <td className="px-2 py-2.5 text-muted-foreground">
                              {line.line_type === "ALLOWANCE"
                                ? "allowance"
                                : money2(Number(line.unit_cost))}
                            </td>
                            <td className="px-2 py-2.5">{money2(lineResult?.totalAmount ?? 0)}</td>
                            <td
                              className={`px-2 py-2.5 ${lineResult?.dpgCost ? "text-accent" : "text-muted-foreground"}`}
                            >
                              {money2(lineResult?.dpgCost ?? 0)}
                            </td>
                            <td className="px-2 py-2.5 text-right">
                              {!locked ? (
                                <OsActions>
                                  {version && ["MATERIAL","LABOR","SUBCONTRACT"].includes(line.line_type) && line.responsibility==="DPG" && scope.commercial_class!=="EXCLUDED" ? <OsActionButton action="edit" onClick={()=>setRateReview({versionId:version.id,scopeId:scope.id,lineId:line.id,kind:line.line_type as RateKind})}>Catalog rate</OsActionButton> : null}
                                  <OsActionButton
                                    action="add"
                                    onClick={() => {
                                      setFactorForm({ ...factorForm, applies_to: "LINE" });
                                      setDialog({ kind: "factor", lineId: line.id });
                                    }}
                                  >
                                    Add factor
                                  </OsActionButton>
                                  <OsActionButton
                                    action="edit"
                                    onClick={() => {
                                      addLine.reset();
                                      setEditLineId(line.id);
                                      setLineForm({
                                        line_type: line.line_type as LineType,
                                        responsibility: line.responsibility,
                                        description: line.description,
                                        material_id: line.material_id ?? "",
                                        vendor_id: line.vendor_id ?? "",
                                        labor_class_id: line.labor_class_id ?? "",
                                        subcontractor_id: line.subcontractor_id ?? "",
                                        quantity: String(line.quantity),
                                        unit_code: line.unit_code,
                                        unit_cost: String(line.unit_cost),
                                        waste_factor: String(Number(line.waste_factor) * 100),
                                        crew_size: String(line.crew_size),
                                        duration: String(line.duration),
                                        burden_factor: String(Number(line.burden_factor) * 100),
                                        allowance_amount: String(line.allowance_amount),
                                        notes: line.notes ?? "",
                                        basis: line.basis ?? "",
                                        basis_source_ref: line.basis_source_ref ?? "",
                                      });
                                      setDialog({ kind: "line", scopeId: scope.id });
                                    }}
                                  >
                                    Edit
                                  </OsActionButton>
                                  <OsActionButton
                                    action="delete"
                                    onClick={() => askRemove("line", line.id, line.description)}
                                  />
                                </OsActions>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </OsTable>

                    {scopeFactorApps.length ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                          Scope factors
                        </span>
                        {scopeFactorApps.map((f) => (
                          <span
                            key={f.id}
                            className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-[var(--os-border)] px-2 py-1 text-xs text-accent"
                          >
                            {f.name}{" "}
                            {f.factor_type === "PERCENTAGE"
                              ? `${f.value}%`
                              : money2(Number(f.value))}
                            {!locked ? (
                              <OsActionButton
                                action="delete"
                                aria-label={`Remove factor ${f.name}`}
                                onClick={() => askRemove("factor", f.id, f.name)}
                              >
                                Remove
                              </OsActionButton>
                            ) : null}
                          </span>
                        ))}
                        <span className="text-xs text-muted-foreground">
                          +{money2(res?.scopeFactorAmount ?? 0)}
                        </span>
                      </div>
                    ) : null}

                    {!locked ? (
                      <div className="flex flex-wrap gap-2">
                        <OsButton
                          onClick={() => {
                            setEditLineId(null);
                            setLineForm({ ...emptyLine, unit_code: scope.unit_code });
                            setDialog({ kind: "line", scopeId: scope.id });
                          }}
                        >
                          Add cost line
                        </OsButton>
                        <OsButton
                          variant="ghost"
                          onClick={() => setDialog({ kind: "factor", scopeId: scope.id })}
                        >
                          Add scope factor
                        </OsButton>
                        <OsButton
                          variant="danger"
                          onClick={() => askRemove("scope", scope.id, scope.name)}
                        >
                          Delete scope
                        </OsButton>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </OsCard>
            );
          })}
        </div>

        {/* Financial panel */}
        <div id="bid-pricing" tabIndex={-1} className="scroll-mt-5 space-y-4 outline-none xl:sticky xl:top-4 xl:self-start xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto">
          <OsCard>
            <h2 className="display mb-4 text-xl">Financial summary</h2>
            <dl className="space-y-2 text-sm">
              {LINE_TYPES.map((type) => (
                <details key={type} className="text-sm">
                  <summary className="flex cursor-pointer justify-between gap-3">
                    <span className="text-muted-foreground">{LINE_TYPE_LABELS[type]}</span>
                    <span>{money2(result.byCategory[type])}</span>
                  </summary>
                  {result.scopes
                    .filter((item) => isScopePriced(item.scope, includedOptional))
                    .flatMap((item) =>
                      item.lines
                        .filter(
                          (line) =>
                            line.line.lineType === type && line.line.responsibility === "DPG",
                        )
                        .map((line) => (
                          <div key={line.line.id} className="my-2 text-xs text-muted-foreground">
                            {item.scope.name} · {line.line.description}: {money2(line.dpgCost)}
                            <p>{line.formula}</p>
                            {line.steps.map((step, index) => (
                              <p key={index}>
                                {step.detail} → {money2(step.runningTotal)}
                              </p>
                            ))}
                          </div>
                        )),
                    )}
                </details>
              ))}
              <details>
                <summary className="flex cursor-pointer justify-between gap-3">
                  <span className="text-muted-foreground">Scope factors</span>
                  <span>{money2(result.scopeFactorAmount)}</span>
                </summary>
                {result.scopes
                  .filter((item) => isScopePriced(item.scope, includedOptional))
                  .flatMap((item) =>
                    item.scopeSteps.map((step, index) => (
                      <p
                        key={`${item.scope.id}-${index}`}
                        className="my-2 text-xs text-muted-foreground"
                      >
                        {item.scope.name} · {step.detail} → {money2(step.runningTotal)}
                      </p>
                    )),
                  )}
              </details>
              <Row label="Base scopes" value={money2(result.baseScopeCost)} />
              <Row
                label="Selected options"
                value={money2(result.directCost - result.baseScopeCost)}
              />
              <Row label="Direct cost" value={money2(result.directCost)} strong />
              <Row label="Project factors" value={money2(result.projectFactorAmount)} />
              <Row label="Projected cost" value={money2(result.projectedCost)} strong />
            </dl>

            <div className="mt-4 border-t border-[var(--os-border)] pt-4">
              <OsInput
                label="Selling price"
                type="number"
                step="0.01"
                value={priceInput}
                disabled={locked}
                onChange={(e) => setPriceInput(e.target.value)}
              />
              {!locked ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  <OsButton
                    variant="ghost"
                    onClick={() =>
                      setPriceInput(
                        String(priceFromMarkup(result.projectedCost, catalog?.defaultMarkup ?? 40)),
                      )
                    }
                  >
                    Price at {catalog?.defaultMarkup ?? 40}% markup
                  </OsButton>
                  <OsButton
                    variant="ghost"
                    onClick={() =>
                      setPriceInput(
                        String(
                          priceFromMargin(result.projectedCost, catalog?.targets.profit ?? 33.33),
                        ),
                      )
                    }
                  >
                    Price at target margin
                  </OsButton>
                </div>
              ) : null}
            </div>

            <dl className="mt-4 space-y-2 border-t border-[var(--os-border)] pt-4 text-sm">
              <Row label="Projected profit" value={money2(result.projectedProfit)} strong />
              <Row label="Margin" value={`${result.marginPercent.toFixed(2)}%`} />
              <Row label="Markup" value={`${result.markupPercent.toFixed(2)}%`} />
            </dl>

            {!locked ? (
              <OsButton
                className="mt-4 w-full"
                disabled={savePricing.isPending}
                onClick={() => savePricing.mutate()}
              >
                {savePricing.isPending ? "Saving…" : "Save pricing to version"}
              </OsButton>
            ) : null}
            {savePricing.error ? (
              <p className="mt-3 text-sm text-destructive">
                {(savePricing.error as Error).message}
              </p>
            ) : null}
          </OsCard>

          <OsCard>
            <h2 className="display mb-4 text-xl">Target economics</h2>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--os-border)]">
                  {["", "Target", "Current", "Variance"].map((h) => (
                    <th
                      key={h}
                      className="py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {targets.rows.map((row) => (
                  <tr
                    key={row.label}
                    className="border-b border-[var(--os-border)]/50 last:border-0"
                  >
                    <td className="py-2 text-foreground">{row.label}</td>
                    <td className="py-2 text-muted-foreground">{row.target.toFixed(2)}%</td>
                    <td className="py-2">{row.current.toFixed(2)}%</td>
                    <td
                      className={`py-2 ${(row.key === "profit" ? row.variance >= 0 : row.variance <= 0) ? "text-emerald-400" : "text-destructive"}`}
                    >
                      {row.variance >= 0 ? "+" : ""}
                      {row.variance.toFixed(2)} pp
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-muted-foreground">
              Other costs (equipment, subcontract, allowances, scope/project factors and other):{" "}
              {money2(targets.otherAmount)} · {targets.otherPercent.toFixed(2)}% of price. These are
              tracked separately and never folded into the materials/labor/profit targets.
            </p>
          </OsCard>

          <OsCard>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="display text-xl">Project factors</h2>
              {!locked ? (
                <OsButton variant="ghost" onClick={() => setDialog({ kind: "factor" })}>
                  Add project factor
                </OsButton>
              ) : null}
            </div>
            {projectFactorApps.length === 0 ? (
              <p className="text-sm text-muted-foreground">No project-level factors applied.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {projectFactorApps.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-2">
                    <span>
                      {f.name} —{" "}
                      {f.factor_type === "PERCENTAGE" ? `${f.value}%` : money2(Number(f.value))} (
                      {f.calculation_mode.toLowerCase()})
                    </span>
                    {!locked ? (
                      <OsActionButton
                        action="delete"
                        onClick={() => askRemove("factor", f.id, f.name)}
                      >
                        Remove factor
                      </OsActionButton>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {showMath && result.projectSteps.length ? (
              <ul className="mt-3 space-y-1 text-[11px] text-muted-foreground">
                {result.projectSteps.map((s, i) => (
                  <li key={i}>
                    {s.name}: {money2(s.amount)} → {money2(s.runningTotal)}
                  </li>
                ))}
              </ul>
            ) : null}
          </OsCard>

          <OsCard>
            <h2 className="display mb-3 text-xl">Not in this price</h2>
            <dl className="space-y-2 text-sm">
              <Row
                label="Options not selected"
                value={money2(
                  result.optionalScopeCost - (result.directCost - result.baseScopeCost),
                )}
              />
              <Row label="Alternates" value={money2(result.alternateScopeCost)} />
              <Row label="Excluded scopes" value={money2(result.excludedScopeCost)} />
            </dl>
          </OsCard>
        </div>
      </div>

      {version ? (
        <div className="mt-6">
          <RecordMediaPanel
            recordType="estimate_version"
            recordId={version.id}
            projectId={null}
            locked={versionLocked}
          />
        </div>
      ) : null}

      {/* Dialogs */}
      {rateReview && !locked && version?.id===rateReview.versionId ? <CatalogRateReview key={rateReview.lineId} {...rateReview} onClose={()=>setRateReview(null)} onApplied={refresh}/> : null}
      {removal ? (
        <OsConfirmAction
          title={`Delete ${removal.kind}?`}
          description={`“${removal.name}” will be removed from this editable version.${removal.kind === "scope" ? " Its cost lines and factors will also be deleted." : ""} This cannot be undone. Earlier versions remain unchanged.`}
          confirmLabel={`Delete ${removal.kind}`}
          destructive
          pending={confirmRemoval.isPending}
          error={confirmRemoval.error?.message}
          onCancel={() => setRemoval(null)}
          onConfirm={() => confirmRemoval.mutate()}
        />
      ) : null}

      {dialog?.kind === "scope" ? (
        <OsDialog
          title={editScopeId ? "Edit scope" : "Add scope"}
          onClose={() => {
            if (!addScope.isPending) setDialog(null);
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <OsInput
              label="Scope name"
              value={scopeForm.name}
              onChange={(e) => setScopeForm({ ...scopeForm, name: e.target.value })}
              className="sm:col-span-2"
            />
            <OsInput
              label="Quantity"
              type="number"
              value={scopeForm.quantity}
              onChange={(e) => setScopeForm({ ...scopeForm, quantity: e.target.value })}
            />
            <OsSelect
              label="Unit"
              value={scopeForm.unit_code}
              onChange={(e) => setScopeForm({ ...scopeForm, unit_code: e.target.value })}
            >
              {(catalog?.units ?? []).map((u) => (
                <option key={u.code} value={u.code}>
                  {u.code} — {u.name}
                </option>
              ))}
            </OsSelect>
            <OsSelect
              label="Execution method"
              value={scopeForm.execution_method}
              onChange={(e) => setScopeForm({ ...scopeForm, execution_method: e.target.value })}
            >
              {EXECUTION_METHODS.map((m) => (
                <option key={m} value={m}>
                  {EXECUTION_METHOD_LABELS[m]}
                </option>
              ))}
            </OsSelect>
            <OsSelect
              label="Commercial class"
              value={scopeForm.commercial_class}
              onChange={(e) => setScopeForm({ ...scopeForm, commercial_class: e.target.value })}
            >
              {COMMERCIAL_CLASSES.map((c) => (
                <option key={c} value={c}>
                  {COMMERCIAL_CLASS_LABELS[c]}
                </option>
              ))}
            </OsSelect>
            <OsTextarea
              label="Customer-facing description"
              value={scopeForm.customer_description}
              onChange={(e) => setScopeForm({ ...scopeForm, customer_description: e.target.value })}
              className="sm:col-span-2"
            />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton
              variant="ghost"
              disabled={
                addScope.isPending ||
                addLine.isPending ||
                addFactor.isPending ||
                createRevision.isPending
              }
              onClick={() => setDialog(null)}
            >
              Cancel
            </OsButton>
            <OsButton
              disabled={!scopeForm.name || addScope.isPending}
              onClick={() => addScope.mutate()}
            >
              {addScope.isPending ? "Saving…" : editScopeId ? "Save scope" : "Add scope"}
            </OsButton>
          </div>
          {addScope.error ? (
            <p className="mt-3 text-sm text-destructive">{(addScope.error as Error).message}</p>
          ) : null}
        </OsDialog>
      ) : null}

      {dialog?.kind === "line" ? (
        <OsDialog
          title={editLineId ? "Edit cost line" : "Add cost line"}
          onClose={() => {
            if (
              !addScope.isPending &&
              !addLine.isPending &&
              !addFactor.isPending &&
              !createRevision.isPending
            )
              setDialog(null);
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <OsSelect
              label="Line type"
              value={lineForm.line_type}
              onChange={(e) =>
                setLineForm({
                  ...lineForm,
                  line_type: e.target.value as LineType,
                  quantity: e.target.value === "SUBCONTRACT" ? "1" : lineForm.quantity,
                })
              }
            >
              {LINE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {LINE_TYPE_LABELS[t]}
                </option>
              ))}
            </OsSelect>
            <OsSelect
              label="Cost responsibility"
              value={lineForm.responsibility}
              onChange={(e) => setLineForm({ ...lineForm, responsibility: e.target.value })}
            >
              {RESPONSIBILITIES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </OsSelect>

            {lineForm.line_type === "MATERIAL" ? (
              <>
                <OsSelect
                  label="Material"
                  value={lineForm.material_id}
                  onChange={(e) => {
                    const m = (catalog?.materials ?? []).find((x) => x.id === e.target.value);
                    const compatibleRates = (catalog?.vendorRates ?? []).filter(
                      (rate) =>
                        rate.material_id === e.target.value &&
                        rate.unit_code === m?.default_unit_code,
                    );
                    const rate =
                      compatibleRates.find((rate) => rate.vendor_id === m?.preferred_vendor_id) ??
                      compatibleRates[0];
                    setLineForm({
                      ...lineForm,
                      material_id: e.target.value,
                      description: m?.name ?? lineForm.description,
                      unit_code: m?.default_unit_code ?? lineForm.unit_code,
                      unit_cost: String(rate?.cost_per_unit ?? m?.default_unit_cost ?? 0),
                      waste_factor: String(((m?.default_waste_factor ?? 0) as number) * 100),
                      vendor_id: rate?.vendor_id ?? m?.preferred_vendor_id ?? "",
                    });
                  }}
                >
                  <option value="">Custom material</option>
                  {lineForm.material_id &&
                  !catalog?.materials.some((row) => row.id === lineForm.material_id) ? (
                    <option value={lineForm.material_id}>
                      Saved material (unavailable for new lines)
                    </option>
                  ) : null}
                  {(catalog?.materials ?? []).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </OsSelect>
                <OsSelect
                  label="Vendor"
                  value={lineForm.vendor_id}
                  onChange={(e) => {
                    const rate = (catalog?.vendorRates ?? []).find(
                      (item) =>
                        item.material_id === lineForm.material_id &&
                        item.vendor_id === e.target.value &&
                        item.unit_code === lineForm.unit_code,
                    );
                    setLineForm({
                      ...lineForm,
                      vendor_id: e.target.value,
                      unit_cost: rate ? String(rate.cost_per_unit) : lineForm.unit_cost,
                    });
                  }}
                >
                  <option value="">None</option>
                  {lineForm.vendor_id &&
                  !catalog?.vendors.some((row) => row.id === lineForm.vendor_id) ? (
                    <option value={lineForm.vendor_id}>
                      Saved vendor (unavailable for new lines)
                    </option>
                  ) : null}
                  {(catalog?.vendors ?? []).map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </OsSelect>
              </>
            ) : null}

            {lineForm.line_type === "LABOR" ? (
              <OsSelect
                label="Labor class"
                value={lineForm.labor_class_id}
                onChange={(e) => {
                  const lc = (catalog?.laborClasses ?? []).find((x) => x.id === e.target.value);
                  setLineForm({
                    ...lineForm,
                    labor_class_id: e.target.value,
                    description: lc?.name ?? lineForm.description,
                    unit_cost: String(lc?.default_rate ?? 0),
                    unit_code: lc?.default_unit_code ?? "DAY",
                    burden_factor: String(((lc?.default_burden_factor ?? 0) as number) * 100),
                  });
                }}
              >
                <option value="">Custom labor</option>
                {lineForm.labor_class_id &&
                !catalog?.laborClasses.some((row) => row.id === lineForm.labor_class_id) ? (
                  <option value={lineForm.labor_class_id}>
                    Saved labor class (unavailable for new lines)
                  </option>
                ) : null}
                {(catalog?.laborClasses ?? []).map((lc) => (
                  <option key={lc.id} value={lc.id}>
                    {lc.name}
                  </option>
                ))}
              </OsSelect>
            ) : null}

            {lineForm.line_type === "SUBCONTRACT" ? (
              <OsSelect
                label="Subcontractor"
                value={lineForm.subcontractor_id}
                onChange={(e) =>
                  setLineForm({
                    ...lineForm,
                    subcontractor_id: e.target.value,
                    description:
                      (catalog?.subcontractors ?? []).find((s) => s.id === e.target.value)?.name ??
                      lineForm.description,
                  })
                }
              >
                <option value="">Select subcontractor</option>
                {lineForm.subcontractor_id &&
                !catalog?.subcontractors.some((row) => row.id === lineForm.subcontractor_id) ? (
                  <option value={lineForm.subcontractor_id}>
                    Saved subcontractor (unavailable for new lines)
                  </option>
                ) : null}
                {(catalog?.subcontractors ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </OsSelect>
            ) : null}

            <OsInput
              label="Description"
              value={lineForm.description}
              onChange={(e) => setLineForm({ ...lineForm, description: e.target.value })}
              className="sm:col-span-2"
            />

            {lineForm.line_type === "ALLOWANCE" ? (
              <OsInput
                label="Allowance amount"
                type="number"
                step="0.01"
                value={lineForm.allowance_amount}
                onChange={(e) => setLineForm({ ...lineForm, allowance_amount: e.target.value })}
              />
            ) : lineForm.line_type === "LABOR" ? (
              <>
                <OsSelect
                  label="Cost unit"
                  value={lineForm.unit_code}
                  onChange={(e) => setLineForm({ ...lineForm, unit_code: e.target.value })}
                >
                  {(catalog?.units ?? []).map((unit) => (
                    <option key={unit.code} value={unit.code}>
                      {unit.code}
                    </option>
                  ))}
                </OsSelect>
                <OsInput
                  label="Crew size"
                  type="number"
                  value={lineForm.crew_size}
                  onChange={(e) => setLineForm({ ...lineForm, crew_size: e.target.value })}
                />
                <OsInput
                  label={`Quantity / duration (${lineForm.unit_code})`}
                  type="number"
                  step="0.5"
                  value={lineForm.duration}
                  onChange={(e) => setLineForm({ ...lineForm, duration: e.target.value })}
                />
                <OsInput
                  label="Rate per unit"
                  type="number"
                  step="0.01"
                  value={lineForm.unit_cost}
                  onChange={(e) => setLineForm({ ...lineForm, unit_cost: e.target.value })}
                />
                <OsInput
                  label="Burden %"
                  type="number"
                  step="1"
                  value={lineForm.burden_factor}
                  onChange={(e) => setLineForm({ ...lineForm, burden_factor: e.target.value })}
                />
              </>
            ) : (
              <>
                <OsInput
                  label="Quantity"
                  type="number"
                  step="0.01"
                  value={lineForm.quantity}
                  onChange={(e) => setLineForm({ ...lineForm, quantity: e.target.value })}
                />
                <OsSelect
                  label="Unit"
                  value={lineForm.unit_code}
                  onChange={(e) => setLineForm({ ...lineForm, unit_code: e.target.value })}
                >
                  {(catalog?.units ?? []).map((u) => (
                    <option key={u.code} value={u.code}>
                      {u.code}
                    </option>
                  ))}
                </OsSelect>
                <OsInput
                  label="Unit cost"
                  type="number"
                  step="0.01"
                  value={lineForm.unit_cost}
                  onChange={(e) => setLineForm({ ...lineForm, unit_cost: e.target.value })}
                />
                <OsInput
                  label="Waste %"
                  type="number"
                  step="0.1"
                  value={lineForm.waste_factor}
                  onChange={(e) => setLineForm({ ...lineForm, waste_factor: e.target.value })}
                />
              </>
            )}

            <label className="block text-xs text-muted-foreground">
              Basis
              <select
                value={lineForm.basis}
                onChange={(e) => setLineForm({ ...lineForm, basis: e.target.value })}
                className="mt-1.5 h-10 w-full rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-sm text-foreground"
              >
                <option value="">Unknown</option>
                {BASIS.map((b) => <option key={b} value={b}>{BASIS_LABELS[b]}</option>)}
              </select>
            </label>
            <OsInput
              label={lineForm.basis === "VERIFIED" ? "Source (required)" : "Source"}
              value={lineForm.basis_source_ref}
              placeholder="Quote #, price list, plan page, measurement"
              onChange={(e) => setLineForm({ ...lineForm, basis_source_ref: e.target.value })}
            />
            <OsTextarea
              label="Notes"
              value={lineForm.notes}
              onChange={(e) => setLineForm({ ...lineForm, notes: e.target.value })}
              className="sm:col-span-2"
            />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Quantity is always recorded for the field, even when the cost is carried by a
            subcontractor or the customer. Responsibility only controls whose money it is.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton
              variant="ghost"
              disabled={
                addScope.isPending ||
                addLine.isPending ||
                addFactor.isPending ||
                createRevision.isPending
              }
              onClick={() => setDialog(null)}
            >
              Cancel
            </OsButton>
            <OsButton disabled={addLine.isPending} onClick={() => addLine.mutate(dialog.scopeId)}>
              {editLineId ? "Save line" : "Add line"}
            </OsButton>
          </div>
          {addLine.error ? (
            <p className="mt-3 text-sm text-destructive">{(addLine.error as Error).message}</p>
          ) : null}
        </OsDialog>
      ) : null}

      {dialog?.kind === "factor" ? (
        <OsDialog
          title="Apply factor"
          onClose={() => {
            if (
              !addScope.isPending &&
              !addLine.isPending &&
              !addFactor.isPending &&
              !createRevision.isPending
            )
              setDialog(null);
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <OsSelect
              label="Factor"
              value={factorForm.factor_id}
              onChange={(e) => {
                const preset = (catalog?.factors ?? []).find((f) => f.id === e.target.value);
                setFactorForm({
                  ...factorForm,
                  factor_id: e.target.value,
                  value: String(preset?.default_value ?? factorForm.value),
                });
              }}
            >
              <option value="">Custom factor</option>
              {(catalog?.factors ?? []).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} (
                  {f.factor_type === "PERCENTAGE" ? `${f.default_value}%` : f.default_value})
                </option>
              ))}
            </OsSelect>
            <OsInput
              label="Value"
              type="number"
              step="0.01"
              value={factorForm.value}
              onChange={(e) => setFactorForm({ ...factorForm, value: e.target.value })}
            />
            {!factorForm.factor_id ? (
              <>
                <OsInput
                  label="Custom name"
                  value={factorForm.name}
                  onChange={(e) => setFactorForm({ ...factorForm, name: e.target.value })}
                />
                <OsSelect
                  label="Type"
                  value={factorForm.factor_type}
                  onChange={(e) => setFactorForm({ ...factorForm, factor_type: e.target.value })}
                >
                  <option value="PERCENTAGE">Percentage</option>
                  <option value="FLAT">Flat amount</option>
                  <option value="UNIT_BASED">Per unit</option>
                </OsSelect>
                <OsSelect
                  label="Calculation"
                  value={factorForm.calculation_mode}
                  onChange={(e) =>
                    setFactorForm({ ...factorForm, calculation_mode: e.target.value })
                  }
                >
                  <option value="ADDITIVE">Additive</option>
                  <option value="COMPOUND">Compound</option>
                </OsSelect>
              </>
            ) : null}
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton
              variant="ghost"
              disabled={
                addScope.isPending ||
                addLine.isPending ||
                addFactor.isPending ||
                createRevision.isPending
              }
              onClick={() => setDialog(null)}
            >
              Cancel
            </OsButton>
            <OsButton
              disabled={addFactor.isPending}
              onClick={() => addFactor.mutate({ scopeId: dialog.scopeId, lineId: dialog.lineId })}
            >
              Apply factor
            </OsButton>
          </div>
          {addFactor.error ? (
            <p className="mt-3 text-sm text-destructive">{(addFactor.error as Error).message}</p>
          ) : null}
        </OsDialog>
      ) : null}

      {dialog?.kind === "revision" ? (
        <OsDialog
          title="Create revision"
          onClose={() => {
            if (
              !addScope.isPending &&
              !addLine.isPending &&
              !addFactor.isPending &&
              !createRevision.isPending
            )
              setDialog(null);
          }}
        >
          <p className="mb-3 text-sm text-muted-foreground">
            This clones v{version?.version_number} into a new editable draft. The source version is
            preserved exactly as it stands.
          </p>
          <OsTextarea
            label="Revision reason"
            value={revisionReason}
            onChange={(e) => setRevisionReason(e.target.value)}
          />
          <div className="mt-4 flex justify-end gap-2">
            <OsButton
              variant="ghost"
              disabled={
                addScope.isPending ||
                addLine.isPending ||
                addFactor.isPending ||
                createRevision.isPending
              }
              onClick={() => setDialog(null)}
            >
              Cancel
            </OsButton>
            <OsButton
              disabled={createRevision.isPending || !revisionReason.trim()}
              onClick={() => createRevision.mutate()}
            >
              {createRevision.isPending ? "Cloning…" : "Create revision"}
            </OsButton>
          </div>
          {createRevision.error ? (
            <p className="mt-3 text-sm text-destructive">
              {(createRevision.error as Error).message}
            </p>
          ) : null}
        </OsDialog>
      ) : null}
      </div>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={strong ? "display text-lg text-foreground" : "text-foreground"}>{value}</dd>
    </div>
  );
}