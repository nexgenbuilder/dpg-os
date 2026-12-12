import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Download, ExternalLink, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { findSopBySlug } from "@/content/sops";
import { buildSopPdfBytes } from "@/lib/sops/sop-pdf";
import { OsCard, OsEmpty, OsPageHeader, OsPill, OsSectionTitle } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/sops/$slug")({
  staticData: { sitemap: false },
  head: ({ params }) => {
    const guide = findSopBySlug(params.slug);
    const title = guide ? `${guide.title} — Portal SOPs` : "SOP Not Found — DPG OS";
    const desc = guide?.purpose ?? "DPG Outdoor Living portal operating procedure.";
    return {
      meta: [
        { title },
        { name: "description", content: desc },
        { property: "og:title", content: title },
        { property: "og:description", content: desc },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary" },
        { name: "robots", content: "noindex" },
      ],
    };
  },
  component: SopDetailPage,
});

function SopDetailPage() {
  const { slug } = Route.useParams();
  const guide = findSopBySlug(slug);
  const [exporting, setExporting] = useState(false);

  if (!guide) {
    return (
      <OsCard>
        <OsEmpty message="That SOP guide could not be found." />
        <Link
          to="/os/sops"
          className="mt-4 inline-flex items-center gap-1.5 text-sm text-accent hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Back to all SOPs
        </Link>
      </OsCard>
    );
  }

  async function handleDownloadPdf() {
    if (!guide) return;
    setExporting(true);
    try {
      const bytes = await buildSopPdfBytes(guide);
      const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `DPG-SOP-${guide.slug}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not export PDF.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <div className="mb-4">
        <Link
          to="/os/sops"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-accent"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> All Portal SOPs
        </Link>
      </div>

      <OsPageHeader
        eyebrow={guide.category}
        title={guide.title}
        subtitle={guide.purpose}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to={guide.route as "/os"}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--os-border)] px-3 text-xs font-medium text-foreground hover:border-accent"
            >
              Open screen <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-foreground disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> {exporting ? "Preparing…" : "Download PDF"}
            </button>
          </div>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <OsPill label={`Who can use it: ${guide.audience}`} tone="muted" />
      </div>

      {guide.screenshot && (
        <div className="mb-6 overflow-hidden rounded-xl border border-[var(--os-border)] bg-muted">
          <img
            src={guide.screenshot}
            alt={`${guide.title} screenshot`}
            className="w-full object-cover object-top"
          />
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <OsCard className="lg:col-span-2">
          <OsSectionTitle>Step-by-step instructions</OsSectionTitle>
          <ol className="space-y-4">
            {guide.steps.map((step, idx) => (
              <li key={step.title} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/15 text-xs font-semibold text-accent">
                  {idx + 1}
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">{step.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{step.detail}</p>
                  {step.tip ? <p className="mt-1 text-xs text-accent">Tip: {step.tip}</p> : null}
                </div>
              </li>
            ))}
          </ol>
        </OsCard>

        <div className="space-y-5">
          <OsCard>
            <OsSectionTitle>
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-accent" /> Rules &amp; guardrails
              </span>
            </OsSectionTitle>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              {guide.rules.map((rule) => (
                <li key={rule} className="border-l-2 border-accent/60 pl-3">
                  {rule}
                </li>
              ))}
            </ul>
          </OsCard>

          {guide.faqs.length > 0 ? (
            <OsCard>
              <OsSectionTitle>Common questions</OsSectionTitle>
              <dl className="space-y-3 text-sm">
                {guide.faqs.map((faq) => (
                  <div key={faq.q}>
                    <dt className="font-medium text-foreground">{faq.q}</dt>
                    <dd className="mt-1 text-muted-foreground">{faq.a}</dd>
                  </div>
                ))}
              </dl>
            </OsCard>
          ) : null}
        </div>
      </div>
    </>
  );
}
