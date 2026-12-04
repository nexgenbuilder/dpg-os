import { createFileRoute } from "@tanstack/react-router";
import { ExternalLink, Sun } from "lucide-react";

import { OsCard, OsEmpty, OsPageHeader, OsPill } from "@/components/os/os-ui";
import { useOsSession } from "@/lib/os-session";

export const Route = createFileRoute("/_authenticated/os/appearance")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Website Appearance — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: AppearancePage,
});

function AppearancePage() {
  const { data: session } = useOsSession();
  const admin = session?.isAdmin;

  if (!admin) return <><OsPageHeader eyebrow="Website" title="APPEARANCE" /><OsCard><OsEmpty message="Website appearance is limited to owner and admin accounts." /></OsCard></>;
  return <>
    <OsPageHeader eyebrow="Website" title="APPEARANCE" subtitle="The DPG Outdoor Living website uses the White presentation." />
    <OsCard className="max-w-xl overflow-hidden p-0">
      <div className="grid min-h-48 place-content-center border-b border-[var(--os-border)] bg-background text-foreground">
        <Sun className="mx-auto size-8 text-accent" />
        <p className="display mt-4 text-4xl">WHITE PRESENTATION</p>
      </div>
      <div className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="display text-2xl">White theme</h2>
          <OsPill label="Live" tone="good" />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Active across the public website and team portal.
        </p>
        <div className="mt-4">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 border border-[var(--os-border)] px-4 py-2 text-[10px] font-bold uppercase text-muted-foreground hover:border-accent hover:text-accent"
          >
            Open website <ExternalLink className="size-3" />
          </a>
        </div>
      </div>
    </OsCard>
  </>;
}