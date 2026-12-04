import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BeforeAfterComparisonsPanel } from "@/components/os/before-after-slider";
import {
  CheckSquare,
  Grid2X2,
  ImageIcon,
  List,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Upload,
  Video,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { MediaProjectLinks } from "@/components/os/media-project-links";
import { OsActionButton } from "@/components/os/os-actions";
import { OsButton, OsInput } from "@/components/os/os-form";
import { OsCard, OsEmpty, OsPageHeader, OsPill, OsSectionTitle, OsTabs, shortDate } from "@/components/os/os-ui";
import { supabase } from "@/integrations/supabase/client";
import { findMediaReferences, type MediaReference } from "@/lib/media-references";
import { uploadLibraryMedia, snapshotFiles, ALLOWED_MEDIA, DuplicateMediaError, type UploadSettings } from "@/lib/media/library-upload";
import { analyzeMediaAsset } from "@/lib/media/media.functions";
import { matchesParsedQuery, parseMediaQuery } from "@/lib/media/media-query";
import {
  UPLOAD_CATEGORIES,
  VISIBILITIES,
  normalizeTags,
  visibilityChangeBlocker,
  visibilityLabel,
  type Visibility,
} from "@/lib/media/media-rules";
import { useOsSession } from "@/lib/os-session";
import { siteMediaDefinitions } from "@/lib/site-media-definitions";

export const Route = createFileRoute("/_authenticated/os/media")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Media Studio — DPG OS" },
      { name: "description", content: "Organize, tag and share DPG project, proposal and website media." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MediaStudio,
});

const LOCKED = ["APPROVED", "SENT", "ACCEPTED"];

export type MediaRow = {
  id: string;
  filename: string;
  url: string;
  alt_text: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  storage_path: string | null;
  storage_bucket: string;
  media_kind: string;
  poster_url?: string | null;
  is_archived: boolean;
  created_at: string;
  visibility: string;
  category: string;
  tags: string[];
  uploaded_by: string | null;
  src: string;
};
type Suggestion = {
  media_id: string;
  description: string | null;
  tags: string[];
  category: string | null;
  quality: string | null;
  status: string;
  error: string | null;
};
type PendingFile = { id: string; file: File; description: string };
type UploadItem = {
  id: string;
  name: string;
  status: "uploading" | "complete" | "failed" | "analyzing" | "duplicate";
  error?: string;
  retry?: { file: PendingFile; settings: UploadSettings; ai: boolean };
};

function useMediaData() {
  return useQuery({
    queryKey: ["os-media"],
    queryFn: async () => {
      const [media, placements, posts, estimates, projects, projectLinks, proposalLinks, suggestions, people] =
        await Promise.all([
          supabase
            .from("media")
            .select(
              "id, filename, url, alt_text, mime_type, size_bytes, storage_path, storage_bucket, media_kind, poster_url, is_archived, created_at, visibility, category, tags, uploaded_by",
            )
            .order("created_at", { ascending: false })
            .limit(1000),
          supabase
            .from("site_media_placements")
            .select("id, placement_key, page_label, placement_label, media_id, default_url, default_alt_text, sort_order, media:media_id(url)")
            .order("page_label")
            .order("sort_order"),
          supabase.from("blog_posts").select("id, title, featured_image_url, social_image_url, body"),
          supabase
            .from("estimate_versions")
            .select("id, version_number, status, proposal_branding, estimate:estimate_id(estimate_code, name)")
            .order("created_at", { ascending: false })
            .limit(300),
          supabase.from("projects").select("id, project_code, name, status").order("name").limit(300),
          supabase.from("media_project_links").select("media_id, project_id"),
          supabase.from("media_proposal_links").select("id, media_id, estimate_version_id"),
          supabase.from("media_ai_suggestions").select("media_id, description, tags, category, quality, status, error"),
          supabase.from("profiles").select("id, full_name"),
        ]);
      for (const r of [media, placements, posts, estimates, projects, projectLinks, proposalLinks, suggestions])
        if (r.error) throw r.error;
      const rows = (media.data ?? []) as Omit<MediaRow, "src">[];
      // Private and client-shareable files are shown through short-lived signed links.
      const signed = new Map<string, string>();
      for (const bucket of ["project-media", "site-media"]) {
        const paths = rows
          .filter((m) => m.visibility !== "public" && m.storage_bucket === bucket && m.storage_path)
          .map((m) => m.storage_path!);
        if (!paths.length) continue;
        const { data } = await supabase.storage.from(bucket).createSignedUrls(paths, 3600);
        for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(`${bucket}:${s.path}`, s.signedUrl);
      }
      return {
        media: rows.map((m) => ({
          ...m,
          src: m.visibility === "public" ? m.url : (signed.get(`${m.storage_bucket}:${m.storage_path}`) ?? ""),
        })) as MediaRow[],
        placements: placements.data ?? [],
        posts: posts.data ?? [],
        estimates: estimates.data ?? [],
        projects: projects.data ?? [],
        projectLinks: projectLinks.data ?? [],
        proposalLinks: proposalLinks.data ?? [],
        suggestions: (suggestions.data ?? []) as Suggestion[],
        people: new Map((people.data ?? []).map((p) => [p.id, p.full_name as string | null])),
      };
    },
  });
}
type MediaData = NonNullable<ReturnType<typeof useMediaData>["data"]>;

const versionLabel = (v: MediaData["estimates"][number]) => {
  const e = v.estimate as { estimate_code?: string; name?: string } | null;
  return `${e?.estimate_code ?? "Estimate"} · ${e?.name ?? "Untitled"} · v${v.version_number}`;
};
const field =
  "h-10 rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-sm text-foreground";

function MediaStudio() {
  const { data, isLoading, error, refetch } = useMediaData();
  const { data: session } = useOsSession();
  const client = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("all");
  const [projectFilter, setProjectFilter] = useState("");
  const [proposalFilter, setProposalFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<PendingFile[]>([]);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState("");

  const refresh = () => {
    void client.invalidateQueries({ queryKey: ["os-media"] });
    void client.invalidateQueries({ queryKey: ["os-media-picker"] });
    void client.invalidateQueries({ queryKey: ["site-media-placements"] });
    void client.invalidateQueries({ queryKey: ["media-links"] });
  };

  const refsFor = (item: MediaRow): MediaReference[] =>
    findMediaReferences(
      item.url,
      (data?.placements ?? []).map((placement) => {
        const selectedUrl = (placement.media as { url?: string } | null)?.url;
        return {
          media_id: placement.media_id,
          placement_label: placement.placement_label,
          ...(selectedUrl ? { selectedUrl } : {}),
        };
      }),
      data?.posts ?? [],
      (data?.estimates ?? []).map((version) => {
        const branding = version.proposal_branding as Record<string, unknown> | null;
        return { estimateLabel: versionLabel(version), logoUrl: branding?.["logo_url"] };
      }),
    );
  const lockedProposalUses = (id: string) =>
    (data?.proposalLinks ?? []).filter(
      (l) =>
        l.media_id === id &&
        LOCKED.includes(data?.estimates.find((v) => v.id === l.estimate_version_id)?.status ?? ""),
    ).length;
  const suggestionFor = (id: string) => data?.suggestions.find((s) => s.media_id === id);

  const queueFiles = async (files: File[]) => {
    const ok = files.filter((f) => ALLOWED_MEDIA.includes(f.type));
    if (ok.length < files.length) setStatus("Some files were skipped: use JPG, PNG, WebP, AVIF, MP4 or WebM.");
    if (!ok.length) return;
    // Phones (iCloud/Google Photos pickers) revoke access to picked files after a moment,
    // so copy each file into memory right away instead of reading it at upload time.
    setStatus(`Preparing ${ok.length} file${ok.length === 1 ? "" : "s"}…`);
    const { copies, unreadable } = await snapshotFiles(ok);
    setStatus(unreadable.length ? `Couldn't open ${unreadable.join(", ")}. Re-select ${unreadable.length === 1 ? "it" : "them"} from the phone's Files or Photos.` : "");
    if (!copies.length) return;
    setPending((p) => [
      ...p,
      ...copies.map((file) => ({ id: crypto.randomUUID(), file, description: file.name.replace(/\.[^.]+$/, "") })),
    ]);
  };

  const runUploads = async (files: PendingFile[], settings: UploadSettings, ai: boolean, allowDuplicate = false) => {
    setPending([]);
    const ids = new Set(files.map((f) => f.id));
    setUploads((u) => [...files.map((f) => ({ id: f.id, name: f.file.name, status: "uploading" as const })), ...u.filter((x) => !ids.has(x.id))]);
    const mark = (id: string, patch: Partial<UploadItem>) =>
      setUploads((u) => u.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    const toAnalyze: { rowId: string; mediaId: string }[] = [];
    for (const f of files) {
      try {
        const res = await uploadLibraryMedia(f.file, f.description, settings, session?.userId, { allowDuplicate });
        if (res.linkErrors.length) mark(f.id, { status: "complete", error: `Saved, but ${res.linkErrors.join("; ")}` });
        else mark(f.id, { status: "complete" });
        if (ai && res.kind === "image") toAnalyze.push({ rowId: f.id, mediaId: res.id });
      } catch (e) {
        const retry = { file: f, settings, ai };
        if (e instanceof DuplicateMediaError) mark(f.id, { status: "duplicate", error: `${e.message} Skipped so the library stays clean.`, retry });
        else mark(f.id, { status: "failed", error: `${e instanceof Error ? e.message : "Upload failed"} (tried 3 times)`, retry });
      }
    }
    refresh();
    for (const a of toAnalyze) {
      mark(a.rowId, { status: "analyzing" });
      try {
        const r = await analyzeMediaAsset({ data: { mediaId: a.mediaId } });
        mark(a.rowId, r.status === "failed" ? { status: "complete", error: `AI: ${"message" in r ? r.message : "failed"}` } : { status: "complete" });
        if (r.status === "failed" && "message" in r && /credit|402|403|limit/i.test(String(r.message))) break;
      } catch (e) {
        mark(a.rowId, { status: "complete", error: `AI: ${(e as Error).message}` });
        break;
      }
      refresh();
    }
  };

  const bulk = useMutation({
    mutationFn: async (action: { type: "project" | "proposal" | "tag" | "visibility" | "archive"; value: string }) => {
      const items = (data?.media ?? []).filter((m) => checked.has(m.id));
      const problems: string[] = [];
      for (const item of items) {
        if (action.type === "project") {
          if (data?.projectLinks.some((l) => l.media_id === item.id && l.project_id === action.value)) continue;
          const { error: e } = await supabase
            .from("media_project_links")
            .insert({ media_id: item.id, project_id: action.value, linked_by: session?.userId ?? null });
          if (e) problems.push(`${item.filename}: ${e.message}`);
        } else if (action.type === "proposal") {
          if (data?.proposalLinks.some((l) => l.media_id === item.id && l.estimate_version_id === action.value)) continue;
          const { error: e } = await supabase
            .from("media_proposal_links")
            .insert({ media_id: item.id, estimate_version_id: action.value });
          if (e) problems.push(`${item.filename}: ${e.message}`);
        } else if (action.type === "tag") {
          const tags = normalizeTags([...item.tags, ...action.value.split(",")]);
          const { error: e } = await supabase.from("media").update({ tags }).eq("id", item.id);
          if (e) problems.push(`${item.filename}: ${e.message}`);
        } else if (action.type === "visibility") {
          const msg = await changeVisibility(item, action.value as Visibility, refsFor(item).length, lockedProposalUses(item.id));
          if (msg) problems.push(`${item.filename}: ${msg}`);
        } else {
          if (refsFor(item).length) {
            problems.push(`${item.filename}: still in use`);
            continue;
          }
          const { error: e } = await supabase.from("media").update({ is_archived: true }).eq("id", item.id);
          if (e) problems.push(`${item.filename}: ${e.message}`);
        }
      }
      return { count: items.length, problems };
    },
    onSuccess: ({ count, problems }) => {
      setStatus(problems.length ? `Done with ${problems.length} skipped — ${problems.slice(0, 3).join(" · ")}` : `Updated ${count} asset${count === 1 ? "" : "s"}.`);
      if (!problems.length) setChecked(new Set());
      refresh();
    },
  });

  const media = data?.media ?? [];
  const parsedSearch = useMemo(() => parseMediaQuery(search), [search]);
  const visible = useMemo(
    () =>
      media.filter((item) => {
        if (tab === "archived" ? !item.is_archived : item.is_archived) return false;
        if (["private", "client", "public"].includes(tab) && item.visibility !== tab) return false;
        if (tab === "review" && suggestionFor(item.id)?.status !== "pending") return false;
        if (kind !== "all" && item.media_kind !== kind) return false;
        if (categoryFilter && item.category !== categoryFilter) return false;
        if (projectFilter && !data?.projectLinks.some((l) => l.media_id === item.id && l.project_id === projectFilter)) return false;
        if (proposalFilter && !data?.proposalLinks.some((l) => l.media_id === item.id && l.estimate_version_id === proposalFilter)) return false;
        return matchesParsedQuery({ ...item, tags: item.tags ?? [], description: suggestionFor(item.id)?.description ?? null }, parsedSearch);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [media, tab, kind, categoryFilter, projectFilter, proposalFilter, parsedSearch, data],
  );
  const reviewCount = data?.suggestions.filter((s) => s.status === "pending").length ?? 0;
  const selected = media.find((m) => m.id === selectedId) ?? null;
  const toggle = (id: string) =>
    setChecked((c) => {
      const n = new Set(c);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  if (error)
    return (
      <OsCard>
        <p role="alert" className="text-destructive">Could not load Media Studio: {error.message}</p>
        <OsActionButton action="open" className="mt-3" onClick={() => void refetch()}>Try again</OsActionButton>
      </OsCard>
    );

  const libraryTab = tab !== "website";
  return (
    <>
      <OsPageHeader
        eyebrow="Media hub"
        title="MEDIA STUDIO"
        subtitle="One library for job-site, proposal and website media — organized by project, tags and AI."
        actions={
          <OsButton onClick={() => fileInput.current?.click()}>
            <Upload className="size-4" />
            Upload media
          </OsButton>
        }
      />
      <input
        ref={fileInput}
        type="file"
        multiple
        accept={ALLOWED_MEDIA.join(",")}
        className="sr-only"
        onChange={(event) => {
          queueFiles(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />
      {status ? (
        <p role="status" className="mb-4 flex items-start justify-between gap-3 text-sm text-accent">
          <span>{status}</span>
          <button aria-label="Dismiss" onClick={() => setStatus("")}><X className="size-4" /></button>
        </p>
      ) : null}

      <OsTabs
        tabs={[
          { id: "all", label: "All" },
          { id: "private", label: "Internal" },
          { id: "client", label: "Client-shareable" },
          { id: "public", label: "Website" },
          { id: "review", label: `Needs review${reviewCount ? ` (${reviewCount})` : ""}` },
          { id: "website", label: "Website placements" },
          { id: "archived", label: "Archived" },
        ]}
        active={tab}
        onChange={(t) => {
          setTab(t);
          setChecked(new Set());
        }}
      />

      {uploads.length ? (
        <OsCard className="mb-4">
          <div className="flex items-center justify-between">
            <OsSectionTitle>Upload queue</OsSectionTitle>
            <OsButton variant="ghost" onClick={() => setUploads((u) => u.filter((x) => x.status === "uploading" || x.status === "analyzing"))}>
              Clear finished
            </OsButton>
          </div>
          <div className="space-y-2">
            {uploads.map((item) => (
              <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm">
                <span className="truncate">{item.name}</span>
                <OsPill
                  label={item.status === "analyzing" ? "AI tagging…" : item.status}
                  tone={item.status === "complete" ? "good" : item.status === "failed" ? "warn" : "muted"}
                />
                {item.error ? <p className={`col-span-2 text-xs ${item.status === "duplicate" ? "text-muted-foreground" : "text-destructive"}`}>{item.error}</p> : null}
                {item.retry && (item.status === "failed" || item.status === "duplicate") ? (
                  <div className="col-span-2">
                    <OsButton variant="ghost" onClick={() => runUploads([item.retry!.file], item.retry!.settings, item.retry!.ai, item.status === "duplicate")}>
                      {item.status === "duplicate" ? "Upload anyway" : "Try again"}
                    </OsButton>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </OsCard>
      ) : null}

      {tab === "website" && data ? <WebsitePlacements data={data} onRefresh={refresh} userId={session?.userId} /> : null}

      {libraryTab ? (
        <>
          <OsCard className="mb-4">
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
              <div className="relative">
                <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
                <input
                  aria-label="Search assets"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Ask in plain words — e.g. before photos of the pool last month"
                  className={`${field} w-full pl-9`}
                />
                {parsedSearch.chips.length ? (
                  <p className="mt-2 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                    Showing:
                    {parsedSearch.chips.map((c) => (
                      <span key={c} className="rounded-full border border-accent/40 px-2 py-0.5 text-foreground">{c}</span>
                    ))}
                  </p>
                ) : null}
              </div>
              <div className="flex gap-2">
                <OsButton variant={layout === "grid" ? "primary" : "ghost"} aria-label="Grid view" onClick={() => setLayout("grid")}>
                  <Grid2X2 className="size-4" />
                </OsButton>
                <OsButton variant={layout === "list" ? "primary" : "ghost"} aria-label="List view" onClick={() => setLayout("list")}>
                  <List className="size-4" />
                </OsButton>
              </div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <select aria-label="File type" value={kind} onChange={(e) => setKind(e.target.value)} className={field}>
                <option value="all">All file types</option>
                <option value="image">Images</option>
                <option value="video">Videos</option>
              </select>
              <select aria-label="Category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={field}>
                <option value="">All categories</option>
                {UPLOAD_CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <select aria-label="Project" value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className={field}>
                <option value="">All projects</option>
                {data?.projects.map((p) => <option key={p.id} value={p.id}>{p.project_code} · {p.name}</option>)}
              </select>
              <select aria-label="Proposal" value={proposalFilter} onChange={(e) => setProposalFilter(e.target.value)} className={field}>
                <option value="">All proposals</option>
                {data?.estimates.map((v) => <option key={v.id} value={v.id}>{versionLabel(v)}</option>)}
              </select>
            </div>
          </OsCard>

          {checked.size && data ? (
            <BulkBar count={checked.size} data={data} pending={bulk.isPending} onAction={(a) => bulk.mutate(a)} onClear={() => setChecked(new Set())} />
          ) : null}

          {pending.length && data ? (
            <UploadPanel
              files={pending}
              data={data}
              onChange={setPending}
              onCancel={() => setPending([])}
              onStart={(settings, ai) => void runUploads(pending, settings, ai)}
            />
          ) : (
            <div
              onDragEnter={(e) => { e.preventDefault(); setDragging(true); }}
              onDragOver={(e) => e.preventDefault()}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); queueFiles(Array.from(e.dataTransfer.files)); }}
              onClick={() => fileInput.current?.click()}
              className={`mb-4 grid min-h-24 cursor-pointer place-items-center rounded-lg border border-dashed p-5 text-center ${dragging ? "border-accent bg-accent/10" : "border-[var(--os-border)]"}`}
            >
              <div>
                <Upload className="mx-auto size-5 text-accent" />
                <p className="mt-2 text-sm">Drop photos or videos here, or tap to choose</p>
                <p className="text-xs text-muted-foreground">You'll pick the project, proposal, tags and visibility next · 100 MB per file</p>
              </div>
            </div>
          )}

          {isLoading ? (
            <OsCard><OsEmpty message="Loading media…" /></OsCard>
          ) : visible.length === 0 ? (
            <OsCard><OsEmpty message={tab === "review" ? "No AI suggestions waiting for review." : "No assets match this view."} /></OsCard>
          ) : layout === "grid" ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {visible.map((item) => (
                <AssetCard
                  key={item.id}
                  item={item}
                  uses={refsFor(item).length}
                  projects={data?.projectLinks.filter((l) => l.media_id === item.id).length ?? 0}
                  suggestion={suggestionFor(item.id)}
                  checked={checked.has(item.id)}
                  onCheck={() => toggle(item.id)}
                  onOpen={() => setSelectedId(item.id)}
                />
              ))}
            </div>
          ) : (
            <OsCard className="divide-y divide-[var(--os-border)] p-0">
              {visible.map((item) => (
                <div key={item.id} className="grid grid-cols-[28px_72px_minmax(0,1fr)_auto] items-center gap-3 p-3">
                  <button aria-label={checked.has(item.id) ? "Deselect" : "Select"} onClick={() => toggle(item.id)}>
                    {checked.has(item.id) ? <CheckSquare className="size-4 text-accent" /> : <Square className="size-4 text-muted-foreground" />}
                  </button>
                  <Thumb item={item} className="aspect-video w-full" />
                  <button onClick={() => setSelectedId(item.id)} className="min-w-0 text-left">
                    <p className="truncate text-sm text-foreground">{item.filename}</p>
                    <p className="truncate text-xs text-muted-foreground">{item.tags.join(", ") || item.alt_text || "No tags"}</p>
                  </button>
                  <div className="text-right text-xs text-muted-foreground">
                    <OsPill label={visibilityLabel(item.visibility)} tone={item.visibility === "public" ? "accent" : "muted"} />
                    <p className="mt-1">{shortDate(item.created_at)}</p>
                  </div>
                </div>
              ))}
            </OsCard>
          )}
          <div className="mt-6">
            <BeforeAfterComparisonsPanel />
          </div>
        </>
      ) : null}

      {selected && data ? (
        <AssetDrawer
          key={selected.id}
          item={selected}
          data={data}
          refs={refsFor(selected)}
          lockedProposalUses={lockedProposalUses(selected.id)}
          suggestion={suggestionFor(selected.id)}
          onRefresh={refresh}
          onClose={() => setSelectedId(null)}
        />
      ) : null}
    </>
  );
}

/** Changes visibility safely. Moving to Website gives the file a public address. Returns an error message or null. */
async function changeVisibility(item: MediaRow, to: Visibility, websiteUses: number, lockedUses: number) {
  if (item.visibility === to) return null;
  const blocked = visibilityChangeBlocker(item.visibility, to, { websiteUses, lockedProposalUses: lockedUses });
  if (blocked) return blocked;
  const { error } = await supabase
    .from("media")
    .update({ visibility: to, url: to === "public" ? `/api/public/media/${item.id}` : "private" })
    .eq("id", item.id);
  if (error) return to === "public" || item.visibility === "public" ? "Only website editors can publish or unpublish website media." : error.message;
  return null;
}

function Thumb({ item, className }: { item: MediaRow; className: string }) {
  if (!item.src)
    return <div className={`${className} grid place-items-center bg-[var(--os-surface)]`}><ImageIcon className="size-5 text-muted-foreground" /></div>;
  return item.media_kind === "video" ? (
    <video src={item.src} muted preload="metadata" className={`${className} bg-background object-cover`} />
  ) : (
    <img src={item.src} alt={item.alt_text ?? ""} loading="lazy" className={`${className} object-cover`} />
  );
}

function AssetCard({
  item, uses, projects, suggestion, checked, onCheck, onOpen,
}: {
  item: MediaRow; uses: number; projects: number; suggestion: Suggestion | undefined;
  checked: boolean; onCheck: () => void; onOpen: () => void;
}) {
  return (
    <div className={`relative overflow-hidden rounded-lg border bg-[var(--os-card)] ${checked ? "border-accent" : "border-[var(--os-border)] hover:border-accent/60"}`}>
      <button
        aria-label={checked ? "Deselect asset" : "Select asset"}
        onClick={onCheck}
        className="absolute left-2 top-2 z-10 rounded-md bg-background/80 p-1 backdrop-blur"
      >
        {checked ? <CheckSquare className="size-4 text-accent" /> : <Square className="size-4 text-muted-foreground" />}
      </button>
      <span className="absolute right-2 top-2 z-10 rounded-md bg-background/80 px-2 py-0.5 text-[10px] uppercase tracking-wide backdrop-blur">
        {visibilityLabel(item.visibility)}
      </span>
      <button onClick={onOpen} className="block w-full text-left">
        <Thumb item={item} className="aspect-video w-full" />
        <div className="p-3">
          <div className="flex items-center gap-2">
            {item.media_kind === "video" ? <Video className="size-4 text-accent" /> : <ImageIcon className="size-4 text-accent" />}
            <p className="min-w-0 flex-1 truncate text-sm">{item.filename}</p>
            {suggestion?.status === "pending" ? <Sparkles className="size-4 text-accent" aria-label="AI suggestions to review" /> : null}
            {suggestion?.status === "processing" ? <span className="text-[10px] text-muted-foreground">AI…</span> : null}
          </div>
          <p className="mt-2 line-clamp-1 text-xs text-muted-foreground">{item.tags.length ? item.tags.map((t) => `#${t}`).join(" ") : item.alt_text || "No tags yet"}</p>
          <div className="mt-3 flex justify-between text-[10px] text-muted-foreground">
            <span>{projects} project{projects === 1 ? "" : "s"}</span>
            <span>{uses} website use{uses === 1 ? "" : "s"}</span>
          </div>
        </div>
      </button>
    </div>
  );
}

function BulkBar({
  count, data, pending, onAction, onClear,
}: {
  count: number; data: MediaData; pending: boolean;
  onAction: (a: { type: "project" | "proposal" | "tag" | "visibility" | "archive"; value: string }) => void;
  onClear: () => void;
}) {
  const [tag, setTag] = useState("");
  return (
    <OsCard className="sticky top-16 z-20 mb-4 border-accent/50">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <strong className="mr-2">{count} selected</strong>
        <select aria-label="Assign to project" disabled={pending} value="" onChange={(e) => e.target.value && onAction({ type: "project", value: e.target.value })} className={`${field} max-w-48`}>
          <option value="">Assign to project…</option>
          {data.projects.map((p) => <option key={p.id} value={p.id}>{p.project_code} · {p.name}</option>)}
        </select>
        <select aria-label="Attach to proposal" disabled={pending} value="" onChange={(e) => e.target.value && onAction({ type: "proposal", value: e.target.value })} className={`${field} max-w-48`}>
          <option value="">Attach to proposal…</option>
          {data.estimates.map((v) => <option key={v.id} value={v.id}>{versionLabel(v)}</option>)}
        </select>
        <select aria-label="Set visibility" disabled={pending} value="" onChange={(e) => {
          const v = e.target.value;
          if (!v) return;
          if (v === "public" && !window.confirm(`Make ${count} asset(s) public on the website?`)) return;
          onAction({ type: "visibility", value: v });
        }} className={`${field} max-w-44`}>
          <option value="">Set visibility…</option>
          {VISIBILITIES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
        </select>
        <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); if (tag.trim()) { onAction({ type: "tag", value: tag }); setTag(""); } }}>
          <input aria-label="Add tags" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Add tags, comma separated" className={`${field} w-48`} />
          <OsButton type="submit" variant="ghost" disabled={pending}>Tag</OsButton>
        </form>
        <OsButton variant="ghost" disabled={pending} onClick={() => onAction({ type: "archive", value: "" })}>Archive</OsButton>
        <OsButton variant="ghost" onClick={onClear}>Clear</OsButton>
      </div>
    </OsCard>
  );
}

function MultiPick({
  label, options, value, onChange,
}: {
  label: string; options: { id: string; label: string }[]; value: string[]; onChange: (v: string[]) => void;
}) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <select aria-label={label} value="" onChange={(e) => e.target.value && !value.includes(e.target.value) && onChange([...value, e.target.value])} className={`${field} mt-1 w-full`}>
        <option value="">Search and choose…</option>
        {options.filter((o) => !value.includes(o.id)).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {value.map((id) => (
          <button key={id} onClick={() => onChange(value.filter((x) => x !== id))} className="inline-flex items-center gap-1 rounded-full border border-accent/40 px-2 py-0.5 text-xs">
            {options.find((o) => o.id === id)?.label ?? id}<X className="size-3" />
          </button>
        ))}
      </div>
    </div>
  );
}

function UploadPanel({
  files, data, onChange, onCancel, onStart,
}: {
  files: PendingFile[]; data: MediaData;
  onChange: (f: PendingFile[]) => void; onCancel: () => void;
  onStart: (s: UploadSettings, ai: boolean) => void;
}) {
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [versionIds, setVersionIds] = useState<string[]>([]);
  const [category, setCategory] = useState("progress");
  const [album, setAlbum] = useState("General");
  const [tags, setTags] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [ai, setAi] = useState(true);
  const previews = useMemo(() => files.map((f) => ({ id: f.id, url: URL.createObjectURL(f.file) })), [files]);
  useEffect(() => () => previews.forEach((p) => URL.revokeObjectURL(p.url)), [previews]);
  const step = "flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground";
  return (
    <OsCard className="mb-4 border-accent/50">
      <div className="flex items-center justify-between">
        <OsSectionTitle>Upload {files.length} file{files.length === 1 ? "" : "s"}</OsSectionTitle>
        <OsButton variant="ghost" aria-label="Cancel upload" onClick={onCancel}><X className="size-4" /></OsButton>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4">
          <section className="flex gap-3">
            <span className={step}>1</span>
            <div className="min-w-0 flex-1 space-y-3">
              <p className="text-sm font-medium">Where does it belong?</p>
              <MultiPick label="Projects" value={projectIds} onChange={setProjectIds} options={data.projects.map((p) => ({ id: p.id, label: `${p.project_code} · ${p.name}` }))} />
              <MultiPick label="Proposals / bids" value={versionIds} onChange={setVersionIds} options={data.estimates.map((v) => ({ id: v.id, label: versionLabel(v) }))} />
            </div>
          </section>
          <section className="flex gap-3">
            <span className={step}>2</span>
            <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
              <p className="text-sm font-medium sm:col-span-2">What is it?</p>
              <label className="text-xs text-muted-foreground">Category
                <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${field} mt-1 w-full`}>
                  {UPLOAD_CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
              <label className="text-xs text-muted-foreground">Album
                <input value={album} onChange={(e) => setAlbum(e.target.value)} className={`${field} mt-1 w-full`} />
              </label>
            </div>
          </section>
          <section className="flex gap-3">
            <span className={step}>3</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Tags</p>
              <input aria-label="Tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="pool, travertine, backyard" className={`${field} mt-1 w-full`} />
              <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                <input type="checkbox" checked={ai} onChange={(e) => setAi(e.target.checked)} />
                <Sparkles className="size-3.5 text-accent" /> Let AI describe and suggest tags (you review them; uses AI credits)
              </label>
            </div>
          </section>
          <section className="flex gap-3">
            <span className={step}>4</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Who can see it?</p>
              <div className="mt-2 grid gap-2">
                {VISIBILITIES.map((v) => (
                  <label key={v.id} className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2 text-sm ${visibility === v.id ? "border-accent bg-accent/5" : "border-[var(--os-border)]"}`}>
                    <input type="radio" name="upload-visibility" checked={visibility === v.id} onChange={() => setVisibility(v.id)} className="mt-1" />
                    <span><strong>{v.label}</strong><span className="block text-xs text-muted-foreground">{v.hint}</span></span>
                  </label>
                ))}
              </div>
            </div>
          </section>
        </div>
        <div>
          <p className="text-sm font-medium">Files</p>
          <ul className="mt-2 max-h-[420px] space-y-2 overflow-y-auto">
            {files.map((f) => {
              const url = previews.find((p) => p.id === f.id)?.url;
              return (
                <li key={f.id} className="grid grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-[var(--os-border)] p-2">
                  {f.file.type.startsWith("video/") ? <Video className="mx-auto size-5 text-accent" /> : <img src={url} alt="" className="aspect-square w-16 rounded object-cover" />}
                  <input
                    aria-label={`Description for ${f.file.name}`}
                    value={f.description}
                    onChange={(e) => onChange(files.map((x) => (x.id === f.id ? { ...x, description: e.target.value } : x)))}
                    className={`${field} min-w-0`}
                  />
                  <button aria-label={`Remove ${f.file.name}`} onClick={() => onChange(files.filter((x) => x.id !== f.id))}><X className="size-4 text-muted-foreground" /></button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <OsButton variant="ghost" onClick={onCancel}>Cancel</OsButton>
        <OsButton
          onClick={() => {
            if (visibility === "public" && !window.confirm("These files will be public on the website. Continue?")) return;
            onStart({ visibility, category, album, tags: tags.split(","), projectIds, versionIds }, ai);
          }}
        >
          <Upload className="size-4" /> Upload {files.length}
        </OsButton>
      </div>
    </OsCard>
  );
}

function AssetDrawer({
  item, data, refs, lockedProposalUses, suggestion, onRefresh, onClose,
}: {
  item: MediaRow; data: MediaData; refs: MediaReference[]; lockedProposalUses: number;
  suggestion: Suggestion | undefined; onRefresh: () => void; onClose: () => void;
}) {
  const [filename, setFilename] = useState(item.filename);
  const [alt, setAlt] = useState(item.alt_text ?? "");
  const [msg, setMsg] = useState("");
  const [pickVersion, setPickVersion] = useState("");
  const proposalLinks = data.proposalLinks.filter((l) => l.media_id === item.id);
  const run = useMutation({
    mutationFn: async (fn: () => Promise<string | null | void>) => fn(),
    onSuccess: (m) => { setMsg(m || "Saved."); onRefresh(); },
    onError: (e) => setMsg((e as Error).message),
  });
  const save = () => run.mutate(async () => {
    const { error } = await supabase.from("media").update({ filename: filename.trim() || item.filename, alt_text: alt.trim() || null }).eq("id", item.id);
    if (error) throw error;
    return "Details saved.";
  });
  const setVis = (to: Visibility) => {
    if (to === "public" && !window.confirm("Make this asset public on the website?")) return;
    run.mutate(async () => (await changeVisibility(item, to, refs.length, lockedProposalUses)) ?? `Now ${visibilityLabel(to)}.`);
  };
  const acceptAi = () => run.mutate(async () => {
    if (!suggestion) return;
    const { error } = await supabase.from("media").update({
      alt_text: suggestion.description ?? item.alt_text,
      tags: normalizeTags([...item.tags, ...suggestion.tags]),
      ...(suggestion.category ? { category: suggestion.category } : {}),
    }).eq("id", item.id);
    if (error) throw error;
    await supabase.from("media_ai_suggestions").update({ status: "accepted" }).eq("media_id", item.id);
    setAlt(suggestion.description ?? alt);
    return "AI suggestions applied.";
  });
  const dismissAi = () => run.mutate(async () => {
    await supabase.from("media_ai_suggestions").update({ status: "dismissed" }).eq("media_id", item.id);
    return "Suggestions dismissed.";
  });
  const analyze = () => run.mutate(async () => {
    const r = await analyzeMediaAsset({ data: { mediaId: item.id } });
    return r.status === "failed" && "message" in r ? `AI could not process this: ${r.message}` : "AI suggestions ready to review.";
  });
  const archive = () => run.mutate(async () => {
    if (!item.is_archived && refs.length) return "Remove website uses before archiving.";
    const { error } = await supabase.from("media").update({ is_archived: !item.is_archived }).eq("id", item.id);
    if (error) throw error;
    return item.is_archived ? "Asset restored." : "Archived — the stored file is kept.";
  });

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-background/70" onClick={onClose}>
      <aside className="h-full w-full max-w-xl overflow-y-auto border-l border-[var(--os-border)] bg-[var(--os-card)] p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <OsSectionTitle>Asset details</OsSectionTitle>
          <OsButton variant="ghost" aria-label="Close asset details" onClick={onClose}><X className="size-4" /></OsButton>
        </div>
        {item.media_kind === "video" ? (
          <video src={item.src} controls preload="metadata" className="mt-4 aspect-video w-full bg-background object-contain" />
        ) : (
          <img src={item.src} alt={item.alt_text ?? ""} className="mt-4 max-h-[45dvh] w-full object-contain" />
        )}
        {msg ? <p role="status" className="mt-3 text-sm text-accent">{msg}</p> : null}

        <div className="mt-5 space-y-5">
          <section>
            <p className="text-xs font-medium uppercase text-muted-foreground">Visibility</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {VISIBILITIES.map((v) => (
                <button key={v.id} disabled={run.isPending} onClick={() => setVis(v.id)} title={v.hint}
                  className={`rounded-lg border p-2 text-left text-xs ${item.visibility === v.id ? "border-accent bg-accent/10 text-foreground" : "border-[var(--os-border)] text-muted-foreground hover:text-foreground"}`}>
                  <strong className="block text-sm">{v.label}</strong>{v.hint}
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-lg border border-accent/30 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-medium"><Sparkles className="size-4 text-accent" /> AI suggestions</p>
              {item.media_kind === "image" || (item.media_kind === "video" && item.poster_url) ? (
                <OsButton variant="ghost" disabled={run.isPending || suggestion?.status === "processing"} onClick={analyze}>
                  {suggestion ? "Re-run" : "Analyze"}
                </OsButton>
              ) : null}
            </div>
            {!suggestion ? (
              <p className="mt-2 text-xs text-muted-foreground">{item.media_kind === "image" ? "Not analyzed yet." : item.poster_url ? "Not analyzed yet. Ask DPG reads the video's cover frame." : "This video has no cover frame, so tag it by hand."}</p>
            ) : suggestion.status === "processing" ? (
              <p className="mt-2 text-xs text-muted-foreground">Analyzing…</p>
            ) : suggestion.status === "failed" ? (
              <p className="mt-2 text-xs text-destructive">{suggestion.error}</p>
            ) : (
              <div className="mt-2 space-y-2 text-sm">
                <p>{suggestion.description}</p>
                <div className="flex flex-wrap gap-1">{suggestion.tags.map((t) => <OsPill key={t} label={t} />)}</div>
                <p className="text-xs text-muted-foreground">
                  Category: {UPLOAD_CATEGORIES.find(([v]) => v === suggestion.category)?.[1] ?? suggestion.category} · Quality: {suggestion.quality}
                  {suggestion.status !== "pending" ? ` · ${suggestion.status}` : ""}
                </p>
                {suggestion.status === "pending" ? (
                  <div className="flex gap-2">
                    <OsButton disabled={run.isPending} onClick={acceptAi}>Apply</OsButton>
                    <OsButton variant="ghost" disabled={run.isPending} onClick={dismissAi}>Dismiss</OsButton>
                  </div>
                ) : null}
              </div>
            )}
          </section>

          <OsInput label="Filename" value={filename} onChange={(e) => setFilename(e.target.value)} />
          <label className="block text-xs text-muted-foreground">
            Description / alt text
            <textarea rows={3} value={alt} onChange={(e) => setAlt(e.target.value)} className="mt-1.5 w-full rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] p-3 text-sm text-foreground" />
          </label>
          <OsButton disabled={run.isPending} onClick={save}>Save details</OsButton>

          <MediaProjectLinks mediaId={item.id} />

          <MediaEditHistory mediaId={item.id} version={`${item.filename}|${item.alt_text}|${item.tags.join()}|${item.visibility}|${item.category}|${item.is_archived}`} />

          <section>
            <p className="text-xs font-medium uppercase text-muted-foreground">Proposals</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {proposalLinks.map((l) => {
                const v = data.estimates.find((x) => x.id === l.estimate_version_id);
                const locked = LOCKED.includes(v?.status ?? "");
                return (
                  <span key={l.id} className="inline-flex items-center gap-1 rounded-full border border-[var(--os-border)] px-2 py-0.5 text-xs">
                    {v ? versionLabel(v) : "Proposal"}
                    {locked ? <span className="text-muted-foreground"> · {v?.status.toLowerCase()}</span> : (
                      <button aria-label="Detach from proposal" onClick={() => run.mutate(async () => {
                        const { error } = await supabase.from("media_proposal_links").delete().eq("id", l.id);
                        if (error) throw error;
                        return "Detached.";
                      })}><X className="size-3" /></button>
                    )}
                  </span>
                );
              })}
              {!proposalLinks.length ? <span className="text-xs text-muted-foreground">Not attached to a proposal.</span> : null}
            </div>
            <div className="mt-2 flex gap-2">
              <select aria-label="Attach to proposal" value={pickVersion} onChange={(e) => setPickVersion(e.target.value)} className={`${field} min-w-0 flex-1`}>
                <option value="">Attach to proposal…</option>
                {data.estimates.filter((v) => !proposalLinks.some((l) => l.estimate_version_id === v.id)).map((v) => <option key={v.id} value={v.id}>{versionLabel(v)}</option>)}
              </select>
              <OsButton variant="ghost" disabled={!pickVersion || run.isPending} onClick={() => run.mutate(async () => {
                const { error } = await supabase.from("media_proposal_links").insert({ media_id: item.id, estimate_version_id: pickVersion });
                if (error) throw error;
                setPickVersion("");
                return item.visibility === "private" ? "Attached. Make it Client-shareable before it can appear in customer documents." : "Attached.";
              })}>Attach</OsButton>
            </div>
          </section>

          <section>
            <p className="text-xs font-medium uppercase text-muted-foreground">Website & journal usage</p>
            {refs.length ? (
              <ul className="mt-2 space-y-2">
                {refs.map((ref, i) => (
                  <li key={`${ref.type}-${ref.label}-${i}`} className="rounded-lg border border-[var(--os-border)] p-2 text-sm">
                    <OsPill label={ref.type} /> <span className="ml-2">{ref.label}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-muted-foreground">Not used on the website or journal.</p>}
          </section>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <p><span className="block text-xs text-muted-foreground">Type</span>{item.mime_type ?? item.media_kind}</p>
            <p><span className="block text-xs text-muted-foreground">Size</span>{formatSize(item.size_bytes)}</p>
            <p><span className="block text-xs text-muted-foreground">Uploaded</span>{shortDate(item.created_at)}</p>
            <p><span className="block text-xs text-muted-foreground">By</span>{(item.uploaded_by && data.people.get(item.uploaded_by)) || "—"}</p>
          </div>

          <OsActionButton action={item.is_archived ? "restore" : "archive"} disabled={run.isPending || (!item.is_archived && refs.length > 0)} onClick={archive}>
            {item.is_archived ? "Restore asset" : "Archive asset"}
          </OsActionButton>
          <p className="text-xs text-muted-foreground">Archiving never deletes the stored file. Assets used on the website must be swapped out first.</p>
        </div>
      </aside>
    </div>
  );
}
function WebsitePlacements({
  data,
  onRefresh,
  userId,
}: {
  data: MediaData;
  onRefresh: () => void;
  userId: string | undefined;
}) {
  const placements = siteMediaDefinitions.map((definition) => ({
    ...definition,
    db: data.placements.find((item) => item.placement_key === definition.key),
  }));
  const grouped = placements.reduce<Record<string, typeof placements>>(
    (groups, placement) => ({
      ...groups,
      [placement.page]: [...(groups[placement.page] ?? []), placement],
    }),
    {},
  );
  const update = useMutation({
    mutationFn: async ({
      placement,
      mediaId,
    }: {
      placement: (typeof placements)[number];
      mediaId: string | null;
    }) => {
      const payload = {
        placement_key: placement.key,
        page_label: placement.page,
        placement_label: placement.label,
        media_id: mediaId,
        default_url: placement.fallback,
        default_alt_text: placement.alt,
        sort_order: placement.order,
        updated_by: userId ?? null,
      };
      const { error } = await supabase
        .from("site_media_placements")
        .upsert(payload, { onConflict: "placement_key" });
      if (error) throw error;
    },
    onSuccess: onRefresh,
  });
  return (
    <div className="space-y-4">
      {Object.entries(grouped).map(([page, pagePlacements]) => (
        <OsCard key={page}>
          <OsSectionTitle>{page}</OsSectionTitle>
          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            {pagePlacements.map((placement) => {
              const media = data.media.find((item) => item.id === placement.db?.media_id);
              return (
                <div
                  key={placement.key}
                  className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 rounded-lg border border-[var(--os-border)] p-3"
                >
                  {placement.kind === "video" ? (
                    <video
                      src={media?.url || placement.fallback}
                      muted
                      loop
                      autoPlay
                      playsInline
                      preload="metadata"
                      className="aspect-[4/3] w-full bg-[var(--os-surface)] object-cover"
                    />
                  ) : (
                    <img
                      src={media?.url || placement.fallback}
                      alt={media?.alt_text || placement.alt}
                      className="aspect-[4/3] w-full object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm">{placement.label}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {media?.filename ?? "Original default"}
                    </p>
                    <div className="mt-2 flex gap-2">
                      <select
                        value={placement.db?.media_id ?? ""}
                        onChange={(event) =>
                          update.mutate({ placement, mediaId: event.target.value || null })
                        }
                        className="min-w-0 flex-1 rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-2 text-xs"
                      >
                        <option value="">Original default</option>
                        {data.media
                          .filter(
                            (item) =>
                              !item.is_archived &&
                              item.visibility === "public" &&
                              item.media_kind === (placement.kind ?? "image"),
                          )
                          .map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.filename}
                            </option>
                          ))}
                      </select>
                      {placement.db?.media_id ? (
                        <OsButton
                          variant="ghost"
                          aria-label="Restore default"
                          title="Restore default"
                          onClick={() => update.mutate({ placement, mediaId: null })}
                        >
                          <RotateCcw className="size-4" />
                        </OsButton>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </OsCard>
      ))}
    </div>
  );
}

function formatSize(bytes: number | null) {
  if (!bytes) return "—";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const HISTORY_FIELD_LABELS: Record<string, string> = {
  filename: "Filename", description: "Description", alt_text: "Description / alt text",
  tags: "Tags", visibility: "Visibility", category: "Category", archived: "Archived",
};

function historyValue(field: string, v: string | null) {
  if (v == null || v === "") return "—";
  if (field === "visibility") return visibilityLabel(v as Visibility);
  if (field === "archived") return v === "true" ? "Yes" : "No";
  return v;
}

function MediaEditHistory({ mediaId, version }: { mediaId: string; version: string }) {
  const q = useQuery({
    queryKey: ["media-edit-history", mediaId, version],
    queryFn: async () => {
      const { data, error } = await supabase.from("media_edit_history")
        .select("id, field, previous_value, new_value, changed_by, created_at")
        .eq("media_id", mediaId).order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      const ids = [...new Set((data ?? []).map((r) => r.changed_by).filter(Boolean))] as string[];
      const names = new Map<string, string>();
      if (ids.length) {
        const { data: people } = await supabase.from("profiles").select("id, full_name").in("id", ids);
        (people ?? []).forEach((p) => names.set(p.id, p.full_name || "Teammate"));
      }
      return (data ?? []).map((r) => ({ ...r, who: r.changed_by ? names.get(r.changed_by) ?? "Teammate" : "System" }));
    },
  });
  return (
    <section>
      <p className="text-xs font-medium uppercase text-muted-foreground">Edit history</p>
      {q.isLoading ? <p className="mt-2 text-xs text-muted-foreground">Loading…</p>
        : !q.data?.length ? <p className="mt-2 text-xs text-muted-foreground">No edits since history started.</p>
        : (
          <ul className="mt-2 space-y-2">
            {q.data.map((r) => (
              <li key={r.id} className="rounded-lg border border-[var(--os-border)] p-2 text-xs">
                <p className="text-muted-foreground">{r.who} · {shortDate(r.created_at)} · {HISTORY_FIELD_LABELS[r.field] ?? r.field}</p>
                <p className="mt-1 break-words"><span className="text-muted-foreground line-through">{historyValue(r.field, r.previous_value)}</span> → <span className="text-foreground">{historyValue(r.field, r.new_value)}</span></p>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
