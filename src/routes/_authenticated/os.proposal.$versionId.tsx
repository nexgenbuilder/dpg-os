import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileText, Lock, Mail, Printer, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { CommunicationComposer } from "@/components/os/communication-composer";
import { ProposalDocument } from "@/components/os/proposal-document";
import { OsActionLink } from "@/components/os/os-actions";
import { OsButton, OsSelect, OsTextarea } from "@/components/os/os-form";
import { OsCard, OsPill, OsSectionTitle, OsTabs } from "@/components/os/os-ui";
import { supabase } from "@/integrations/supabase/client";
import {
  buildEstimateInput,
  useEstimate,
  useEstimatingCatalog,
  useProposalSource,
  useVersionDetail,
} from "@/lib/estimating/data";
import { buildProposal, type ProposalMeta } from "@/lib/estimating/proposal";
import { useCanWrite } from "@/lib/os-permissions";
import { isVersionLocked, VERSION_STATUS_LABELS } from "@/lib/estimating/types";
import logoAsset from "@/assets/dpg-logo-black.png.asset.json";

export const Route = createFileRoute("/_authenticated/os/proposal/$versionId")({
  head: () => ({
    meta: [{ title: "Proposal Studio — DPG OS" }, { name: "robots", content: "noindex" }],
  }),
  component: ProposalStudio,
});

const sections = [
  { id: "cover", label: "Cover" },
  { id: "scope", label: "Scope of work" },
  { id: "options", label: "Options & alternates" },
  { id: "materials", label: "Materials & design" },
  { id: "timeline", label: "Timeline" },
  { id: "payment", label: "Payment & terms" },
  { id: "conditions", label: "Exclusions & allowances" },
  { id: "acceptance", label: "Acceptance" },
] as const;

function ProposalStudio() {
  const { versionId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: canWrite = false } = useCanWrite("estimating");
  const { data: source, isLoading, error: sourceError } = useProposalSource(versionId);
  const estimateId = source?.version.estimate_id ?? "";
  const { data: estimateData } = useEstimate(estimateId);
  const { data: detail, error: detailError } = useVersionDetail(versionId);
  const { data: catalog, error: catalogError } = useEstimatingCatalog();
  const [mode, setMode] = useState("edit");
  const [section, setSection] = useState("cover");
  const [showComposer, setShowComposer] = useState(false);
  const [descriptions, setDescriptions] = useState<Record<string, string>>({});
  const [savedDescriptions, setSavedDescriptions] = useState<Record<string, string>>({});

  const version = source?.version;
  const locked = !version || isVersionLocked(version.status) || !canWrite;
  const printable = Boolean(version && ["APPROVED", "SENT", "ACCEPTED"].includes(version.status));
  const included = useMemo(
    () => (detail?.scopes ?? []).filter((scope) => scope.is_selected).map((scope) => scope.id),
    [detail],
  );

  useEffect(() => {
    if (!detail) return;
    const next = Object.fromEntries(
      detail.scopes.map((scope) => [scope.id, scope.customer_description ?? ""]),
    );
    setDescriptions(next);
    setSavedDescriptions(next);
  }, [detail]);

  const proposal = useMemo(() => {
    if (!version || !detail) return null;
    const input = buildEstimateInput(
      detail.scopes as never,
      detail.lines,
      detail.factorApps as never,
      Number(version.selling_price) || 0,
      included,
    );
    const estimate = source?.estimate;
    const contact = estimate?.["contact"] as {
      first_name?: string;
      last_name?: string;
      email?: string;
    } | null;
    const company = estimate?.["company"] as { name?: string } | null;
    const property = estimate?.["property"] as {
      address?: string;
      city?: string;
      state?: string;
      postal_code?: string;
    } | null;
    const branding = { ...(version.proposal_branding ?? catalog?.branding ?? {}) } as Record<
      string,
      unknown
    >;
    if (!branding["logo_url"]) branding["logo_url"] = logoAsset.url;
    const meta: ProposalMeta = {
      estimateCode: (estimate?.["estimate_code"] as string) ?? "",
      estimateName: (estimate?.["name"] as string) ?? "",
      versionNumber: version.version_number,
      status: version.status,
      preparedFor:
        company?.name ??
        [contact?.first_name, contact?.last_name].filter(Boolean).join(" ") ??
        "Client not linked",
      propertyAddress: property
        ? [property.address, property.city, property.state, property.postal_code]
            .filter(Boolean)
            .join(", ")
        : "",
      date: new Date().toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
      customerDescriptions: descriptions,
      allowanceDescriptions: detail.lines
        .filter((line) => line.line_type === "ALLOWANCE")
        .map((line) => ({
          scopeId: line.scope_id,
          description: line.description,
          amount: Number(line.allowance_amount),
        })),
      branding,
    };
    return buildProposal(input, meta);
  }, [version, detail, source, catalog, included, descriptions]);

  const saveDescriptions = useMutation({
    mutationFn: async () => {
      if (!version || locked) throw new Error("This estimate version is locked or view-only.");
      const changed = Object.entries(descriptions).filter(
        ([id, value]) => value !== savedDescriptions[id],
      );
      for (const [id, value] of changed) {
        const { error } = await supabase
          .from("estimate_scopes")
          .update({ customer_description: value.trim() || null })
          .eq("id", id)
          .eq("version_id", version.id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      setSavedDescriptions(descriptions);
      void queryClient.invalidateQueries({ queryKey: ["estimate-version", versionId] });
      void queryClient.invalidateQueries({ queryKey: ["proposal-source", versionId] });
    },
  });

  if (sourceError || detailError || catalogError)
    return (
      <OsCard>
        <p role="alert" className="text-destructive">
          {(sourceError ?? detailError ?? catalogError)?.message}
        </p>
      </OsCard>
    );
  if (!isLoading && !source) return <OsCard>Estimate version not found.</OsCard>;
  if (isLoading || !proposal || !version || !detail)
    return <OsCard>Loading Proposal Studio…</OsCard>;

  const estimate = source.estimate;
  const contact = estimate?.["contact"] as {
    first_name?: string;
    last_name?: string;
    email?: string;
  } | null;
  const clientName = [contact?.first_name, contact?.last_name].filter(Boolean).join(" ");
  const dirty = JSON.stringify(descriptions) !== JSON.stringify(savedDescriptions);
  const missingDescriptions = proposal.baseScopes.filter((scope) => !scope.description).length;
  const eligibleVersions = (estimateData?.versions ?? []).filter((item) =>
    ["DRAFT", "IN_REVIEW", "APPROVED", "SENT", "ACCEPTED"].includes(item.status),
  );

  return (
    <div className="pb-20">
      <div className="mb-5 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-accent">
            Proposal Studio
          </p>
          <h1 className="display mt-1 truncate text-3xl text-foreground sm:text-4xl">
            {proposal.estimateName}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {proposal.preparedFor}
            {proposal.propertyAddress ? ` · ${proposal.propertyAddress}` : ""}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <OsPill
              label={
                VERSION_STATUS_LABELS[version.status as keyof typeof VERSION_STATUS_LABELS] ??
                version.status
              }
              tone={version.status === "ACCEPTED" ? "good" : "accent"}
            />
            <OsPill label={`Estimate ${proposal.estimateCode}`} />
            <OsPill label={`Version ${proposal.versionNumber}`} />
            {locked ? (
              <OsPill label="Locked / view only" />
            ) : (
              <OsPill label="Editable" tone="good" />
            )}
          </div>
        </div>
        <OsActionLink to="/os/estimating/$id" params={{ id: version.estimate_id }}>
          Bid
        </OsActionLink>
      </div>

      <div className="no-print mb-5 flex flex-wrap items-center gap-2 rounded-lg border border-[var(--os-border)] bg-[var(--os-card)] p-3">
        <OsSelect
          aria-label="Proposal version"
          value={versionId}
          onChange={(event) =>
            void navigate({
              to: "/os/proposal/$versionId",
              params: { versionId: event.target.value },
            })
          }
          className="w-48"
        >
          {eligibleVersions.map((item) => (
            <option key={item.id} value={item.id}>
              v{item.version_number} ·{" "}
              {VERSION_STATUS_LABELS[item.status as keyof typeof VERSION_STATUS_LABELS] ??
                item.status}
            </option>
          ))}
        </OsSelect>
        <OsButton variant="ghost" onClick={() => setShowComposer((value) => !value)}>
          <Mail className="size-4" />
          Prepare email
        </OsButton>
        <OsButton
          variant="ghost"
          disabled={!printable}
          title={
            printable
              ? "Print or save this approved proposal as PDF"
              : "Approve the estimate before printing"
          }
          onClick={() => window.print()}
        >
          <Printer className="size-4" />
          Print / save PDF
        </OsButton>
        <OsButton disabled title="Private generated PDFs require the document service">
          <FileText className="size-4" />
          Generate final PDF
        </OsButton>
        <span className="ml-auto text-xs text-muted-foreground">
          {saveDescriptions.isPending
            ? "Saving…"
            : dirty
              ? "Unsaved changes"
              : saveDescriptions.isSuccess
                ? "Saved"
                : "Up to date"}
        </span>
      </div>

      {showComposer ? (
        <div className="no-print mb-5">
          <CommunicationComposer
            context={{
              contactId: estimate?.contact_id as string | null,
              recipient: contact?.email ?? null,
              recipientName: clientName,
              relatedType: estimate?.opportunity_id ? "opportunity" : "estimate",
              relatedId: (estimate?.opportunity_id as string | null) ?? (estimate?.id as string),
              relatedLabel: proposal.estimateName,
              proposalVersion: proposal.versionNumber,
              proposalStatus: proposal.status,
            }}
            onClose={() => setShowComposer(false)}
          />
        </div>
      ) : null}

      <div className="no-print mb-5 lg:hidden">
        <OsTabs
          tabs={[
            { id: "edit", label: "Edit" },
            { id: "preview", label: "Preview" },
          ]}
          active={mode}
          onChange={setMode}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(300px,0.72fr)_minmax(0,1.28fr)]">
        <aside className={`no-print space-y-4 ${mode === "preview" ? "hidden lg:block" : "block"}`}>
          <OsCard>
            <OsSectionTitle>Document sections</OsSectionTitle>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
              {sections.map((item) => (
                <OsButton
                  key={item.id}
                  variant={section === item.id ? "primary" : "ghost"}
                  className="justify-start text-left"
                  onClick={() => setSection(item.id)}
                >
                  {item.label}
                </OsButton>
              ))}
            </div>
          </OsCard>

          {section === "scope" ? (
            <OsCard className="space-y-4">
              <div>
                <OsSectionTitle>Customer-facing scope</OsSectionTitle>
                <p className="text-sm text-muted-foreground">
                  Improve the narrative only. Quantities, prices, options, and cost logic stay in
                  Bid Development.
                </p>
              </div>
              {detail.scopes.map((scope) => (
                <OsTextarea
                  key={scope.id}
                  label={`${scope.name} · ${Number(scope.quantity).toLocaleString()} ${scope.unit_code}`}
                  rows={5}
                  disabled={locked}
                  value={descriptions[scope.id] ?? ""}
                  onChange={(event) =>
                    setDescriptions((current) => ({ ...current, [scope.id]: event.target.value }))
                  }
                />
              ))}
              <OsButton
                disabled={locked || !dirty || saveDescriptions.isPending}
                onClick={() => saveDescriptions.mutate()}
              >
                {saveDescriptions.isPending ? "Saving…" : "Save descriptions"}
              </OsButton>
              {saveDescriptions.error ? (
                <p role="alert" className="text-sm text-destructive">
                  {saveDescriptions.error.message}
                </p>
              ) : null}
            </OsCard>
          ) : section === "cover" ? (
            <OsCard className="space-y-4">
              <OsSectionTitle>Cover & identity</OsSectionTitle>
              <p className="text-sm text-muted-foreground">
                The title, client, property, date, version, and logo come from this estimate and its
                branding snapshot.
              </p>
              <div className="rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] p-3 text-sm">
                <p>{proposal.estimateName}</p>
                <p className="text-muted-foreground">{proposal.preparedFor}</p>
                <p className="text-muted-foreground">
                  {proposal.propertyAddress || "No property address linked"}
                </p>
              </div>
              <Unavailable
                title="Cover photography and project vision"
                text="These need persisted proposal document fields and an approved asset relationship."
              />
            </OsCard>
          ) : section === "options" ? (
            <OsCard>
              <OsSectionTitle>Options & alternates</OsSectionTitle>
              <p className="text-sm text-muted-foreground">
                Selections remain authoritative in Bid Development.
              </p>
              <div className="mt-4 space-y-2">
                {[...proposal.options, ...proposal.alternates].map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between gap-3 border-b border-[var(--os-border)] pb-2 text-sm"
                  >
                    <span>{item.name}</span>
                    <OsPill
                      label={
                        proposal.selectedOptionIds.includes(item.id) ? "Included" : "Not included"
                      }
                      tone={proposal.selectedOptionIds.includes(item.id) ? "good" : "muted"}
                    />
                  </div>
                ))}
              </div>
              <Link
                to="/os/estimating/$id"
                params={{ id: version.estimate_id }}
                className="mt-4 inline-block text-sm text-accent"
              >
                Review selections in Bid Development →
              </Link>
            </OsCard>
          ) : section === "conditions" ? (
            <OsCard>
              <OsSectionTitle>Exclusions & allowances</OsSectionTitle>
              <p className="text-sm text-muted-foreground">
                {proposal.exclusions.length} exclusions and {proposal.allowances.length} allowances
                are carried from the estimate without changing contract calculations.
              </p>
            </OsCard>
          ) : section === "payment" ? (
            <OsCard className="space-y-4">
              <OsSectionTitle>Payment & terms</OsSectionTitle>
              <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                {proposal.branding.paymentTerms}
              </p>
              <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                {proposal.branding.terms}
              </p>
              <Unavailable
                title="Structured payment milestones"
                text="Deposit, mobilization, progress, and final-payment percentages need a validated document contract before editing."
              />
            </OsCard>
          ) : (
            <OsCard className="space-y-4">
              <OsSectionTitle>{sections.find((item) => item.id === section)?.label}</OsSectionTitle>
              <Unavailable
                title="Section not yet persisted"
                text="This section will remain unavailable until its content, approval, and document-history contract exists. No schedule, warranty, material specification, or acceptance promise is being invented."
              />
            </OsCard>
          )}

          <OsCard>
            <OsSectionTitle>Readiness</OsSectionTitle>
            <div className="space-y-2 text-sm">
              <Readiness
                ok={!missingDescriptions}
                label={
                  missingDescriptions
                    ? `${missingDescriptions} base scopes need customer descriptions`
                    : "Base scope descriptions complete"
                }
              />
              <Readiness
                ok={printable}
                label={
                  printable ? "Approved for printing" : "Approve estimate before final printing"
                }
              />
              <Readiness
                ok={Boolean(contact?.email)}
                label={contact?.email ? "Customer email available" : "No customer email linked"}
              />
              <Readiness ok={false} label="Email delivery provider not connected" />
            </div>
          </OsCard>

          <OsCard>
            <OsSectionTitle>Document style</OsSectionTitle>
            <OsSelect label="Style" value="detailed" disabled>
              <option value="essential">Essential Proposal</option>
              <option value="detailed">Detailed Construction Proposal</option>
              <option value="luxury">Luxury Presentation Proposal</option>
            </OsSelect>
            <p className="mt-3 text-xs text-muted-foreground">
              Style selection is preview-only until document versions persist a chosen template. The
              current detailed layout remains authoritative.
            </p>
          </OsCard>
        </aside>

        <main className={`${mode === "edit" ? "hidden lg:block" : "block"}`}>
          <div className="no-print mb-3 flex items-center gap-2 text-xs text-muted-foreground">
            <Lock className="size-3.5" />
            Preview contains only customer-safe proposal data.
          </div>
          <ProposalDocument proposal={proposal} />
        </main>
      </div>
    </div>
  );
}

function Unavailable({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-lg border border-dashed border-[var(--os-border)] p-3">
      <p className="flex items-center gap-2 text-sm font-medium text-foreground">
        <Lock className="size-4 text-muted-foreground" />
        {title}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{text}</p>
    </div>
  );
}

function Readiness({ ok, label }: { ok: boolean; label: string }) {
  const Icon = ok ? CheckCircle2 : TriangleAlert;
  return (
    <p className="flex items-start gap-2">
      <Icon className={`mt-0.5 size-4 shrink-0 ${ok ? "text-accent" : "text-muted-foreground"}`} />
      {label}
    </p>
  );
}
