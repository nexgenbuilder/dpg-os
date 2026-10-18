import { MediaProjectLinks } from "@/components/os/media-project-links";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Grid2X2, ImageIcon, List, Lock, RotateCcw, Search, Upload, Video, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { OsActionButton } from "@/components/os/os-actions";
import { OsButton, OsInput } from "@/components/os/os-form";
import {
  OsCard,
  OsEmpty,
  OsPageHeader,
  OsPill,
  OsSectionTitle,
  OsTabs,
  shortDate,
} from "@/components/os/os-ui";
import { supabase } from "@/integrations/supabase/client";
import { findMediaReferences, type MediaReference } from "@/lib/media-references";
import { uploadMedia } from "@/lib/media-upload";
import { useOsSession } from "@/lib/os-session";
import { siteMediaDefinitions } from "@/lib/site-media-definitions";

export const Route = createFileRoute("/_authenticated/os/media")({
  head: () => ({
    meta: [{ title: "Media Studio — DPG OS" }, { name: "robots", content: "noindex" }],
  }),
  component: MediaStudio,
});

export type MediaRow = {
  id: string;
  filename: string;
  url: string;
  alt_text: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  storage_path: string | null;
  media_kind: string;
  is_archived: boolean;
  created_at: string;
};
type UploadItem = {
  id: string;
  file: File;
  status: "queued" | "uploading" | "complete" | "failed";
  error?: string;
};
type MediaArchiveMutation = {
  isPending: boolean;
  error: Error | null;
  mutate: (item: MediaRow) => void;
};
type MediaSaveMutation = {
  isPending: boolean;
  error: Error | null;
  mutate: (input: { item: MediaRow; filename: string; alt: string }) => void;
};

function useMediaData() {
  return useQuery({
    queryKey: ["os-media"],
    queryFn: async () => {
      const [media, placements, posts, estimates, projects] = await Promise.all([
        supabase
          .from("media")
          .select(
            "id, filename, url, alt_text, mime_type, size_bytes, storage_path, media_kind, is_archived, created_at",
          )
          .eq("visibility", "public")
          .order("created_at", { ascending: false }),
        supabase
          .from("site_media_placements")
          .select(
            "id, placement_key, page_label, placement_label, media_id, default_url, default_alt_text, sort_order, media:media_id(url)",
          )
          .order("page_label")
          .order("sort_order"),
        supabase.from("blog_posts").select("id, title, featured_image_url, social_image_url, body"),
        supabase
          .from("estimate_versions")
          .select(
            "id, version_number, proposal_branding, estimate:estimate_id(estimate_code, name)",
          ),
        supabase
          .from("projects")
          .select("id, project_code, name, status")
          .order("created_at", { ascending: false })
          .limit(50),
      ]);
      for (const result of [media, placements, posts, estimates, projects])
        if (result.error) throw result.error;
      return {
        media: (media.data ?? []) as MediaRow[],
        placements: placements.data ?? [],
        posts: posts.data ?? [],
        estimates: estimates.data ?? [],
        projects: projects.data ?? [],
      };
    },
  });
}

function MediaStudio() {
  const { data, isLoading, error, refetch } = useMediaData();
  const { data: session } = useOsSession();
  const client = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("all");
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [selected, setSelected] = useState<MediaRow | null>(null);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState("");

  const refresh = () => {
    void client.invalidateQueries({ queryKey: ["os-media"] });
    void client.invalidateQueries({ queryKey: ["os-media-picker"] });
    void client.invalidateQueries({ queryKey: ["site-media-placements"] });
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
        const estimate = version.estimate as { estimate_code?: string; name?: string } | null;
        const branding = version.proposal_branding as Record<string, unknown> | null;
        return {
          estimateLabel: `${estimate?.estimate_code ?? estimate?.name ?? "Estimate"} v${version.version_number}`,
          logoUrl: branding?.["logo_url"],
        };
      }),
    );

  const saveDetails = useMutation({
    mutationFn: async ({
      item,
      filename,
      alt,
    }: {
      item: MediaRow;
      filename: string;
      alt: string;
    }) => {
      const { error: saveError } = await supabase
        .from("media")
        .update({ filename: filename.trim() || item.filename, alt_text: alt.trim() || null })
        .eq("id", item.id);
      if (saveError) throw saveError;
    },
    onSuccess: () => {
      setStatus("Asset details saved.");
      refresh();
    },
  });

  const archive = useMutation({
    mutationFn: async (item: MediaRow) => {
      const refs = refsFor(item);
      if (!item.is_archived && refs.length)
        throw new Error(
          `This asset is still used in ${refs.length} place${refs.length === 1 ? "" : "s"}. Remove those references before archiving.`,
        );
      const { error: archiveError } = await supabase
        .from("media")
        .update({ is_archived: !item.is_archived })
        .eq("id", item.id);
      if (archiveError) throw archiveError;
    },
    onSuccess: (_, item) => {
      setStatus(
        item.is_archived ? "Asset restored." : "Asset archived without deleting its stored file.",
      );
      setSelected(null);
      refresh();
    },
  });

  const queueFiles = (files: File[]) => {
    const next = files.map((file) => ({
      id: crypto.randomUUID(),
      file,
      status: "queued" as const,
    }));
    setUploads((current) => [...next, ...current]);
    void runUploads(next);
  };

  const runUploads = async (items: UploadItem[]) => {
    for (const item of items) {
      setUploads((current) =>
        current.map((row) => (row.id === item.id ? { ...row, status: "uploading" } : row)),
      );
      try {
        await uploadMedia(item.file, item.file.name.replace(/\.[^.]+$/, ""), session?.userId);
        setUploads((current) =>
          current.map((row) =>
            row.id === item.id ? { id: row.id, file: row.file, status: "complete" } : row,
          ),
        );
      } catch (uploadError) {
        setUploads((current) =>
          current.map((row) =>
            row.id === item.id
              ? {
                  ...row,
                  status: "failed",
                  error: uploadError instanceof Error ? uploadError.message : "Upload failed",
                }
              : row,
          ),
        );
      }
    }
    refresh();
  };

  const activeMedia =
    data?.media.filter((item) => (tab === "archived" ? item.is_archived : !item.is_archived)) ?? [];
  const visible = useMemo(
    () =>
      activeMedia.filter((item) => {
        const matchesKind = kind === "all" || item.media_kind === kind;
        const matchesSearch =
          !search.trim() ||
          [item.filename, item.alt_text].some((value) =>
            value?.toLowerCase().includes(search.toLowerCase()),
          );
        if (tab === "recent")
          return (
            matchesKind &&
            matchesSearch &&
            Date.now() - new Date(item.created_at).getTime() < 30 * 86400000
          );
        return matchesKind && matchesSearch;
      }),
    [activeMedia, kind, search, tab],
  );

  if (error)
    return (
      <OsCard>
        <p role="alert" className="text-destructive">
          Could not load Media Studio: {error.message}
        </p>
        <OsActionButton action="open" className="mt-3" onClick={() => void refetch()}>
          Try again
        </OsActionButton>
      </OsCard>
    );

  return (
    <>
      <OsPageHeader
        eyebrow="Content operations"
        title="MEDIA STUDIO"
        subtitle="Organize reusable website, journal, proposal, and future project assets in one library."
        actions={
          <OsButton onClick={() => fileInput.current?.click()}>
            <Upload className="size-4" />
            Upload assets
          </OsButton>
        }
      />
      <input
        ref={fileInput}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm"
        className="sr-only"
        onChange={(event) => {
          queueFiles(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />
      <div className="mb-4 rounded-lg border border-accent/30 bg-[var(--os-card)] p-4">
        <p className="flex items-start gap-2 text-sm text-foreground">
          <Lock className="mt-0.5 size-4 shrink-0 text-accent" />
          <span>
            <strong>Public-capable library.</strong> Current assets can be served through a public
            media address. Do not upload private customer job-site photography until private
            delivery and visibility controls are available.
          </span>
        </p>
      </div>
      {status ? (
        <p role="status" className="mb-4 text-sm text-accent">
          {status}
        </p>
      ) : null}

      <OsTabs
        tabs={[
          { id: "all", label: "All assets" },
          { id: "projects", label: "Projects" },
          { id: "website", label: "Website media" },
          { id: "content", label: "Blog & content" },
          { id: "proposals", label: "Proposal assets" },
          { id: "recent", label: "Recent" },
          { id: "archived", label: "Archived" },
        ]}
        active={tab}
        onChange={setTab}
      />

      {uploads.length ? (
        <OsCard className="mb-4">
          <div className="flex items-center justify-between">
            <OsSectionTitle>Upload queue</OsSectionTitle>
            <OsButton
              variant="ghost"
              onClick={() =>
                setUploads((current) => current.filter((item) => item.status === "uploading"))
              }
            >
              Clear finished
            </OsButton>
          </div>
          <div className="space-y-2">
            {uploads.map((item) => (
              <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm">
                <span className="truncate">{item.file.name}</span>
                <OsPill
                  label={item.status}
                  tone={
                    item.status === "complete"
                      ? "good"
                      : item.status === "failed"
                        ? "warn"
                        : "muted"
                  }
                />
                {item.error ? (
                  <p className="col-span-2 text-xs text-destructive">
                    {item.error}{" "}
                    <button className="text-accent" onClick={() => void runUploads([item])}>
                      Retry
                    </button>
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </OsCard>
      ) : null}

      {tab === "website" && data ? (
        <WebsitePlacements data={data} onRefresh={refresh} userId={session?.userId} />
      ) : null}
      {tab === "projects" ? (
        <CollectionShell
          title="Project media collections"
          items={(data?.projects ?? []).map(
            (project) => `${project.project_code} · ${project.name}`,
          )}
          message="Project records are available, but no safe project-to-asset association or private delivery exists yet. Assets are not being attached or published from this screen."
        />
      ) : null}
      {tab === "proposals" ? (
        <CollectionShell
          title="Proposal assets"
          items={(data?.estimates ?? []).slice(0, 20).map((version) => {
            const estimate = version.estimate as { estimate_code?: string; name?: string } | null;
            return `${estimate?.estimate_code ?? "Estimate"} · ${estimate?.name ?? "Untitled"} · v${version.version_number}`;
          })}
          message="Approved proposal branding snapshots are checked before archival. Cover and gallery assets require a dedicated immutable document relationship."
        />
      ) : null}
      {tab === "content" ? (
        <CollectionShell
          title="Blog & content usage"
          items={(data?.posts ?? []).map((post) => post.title)}
          message="Journal featured, social, and body image references are protected from archival and remain editable in the post editor."
        />
      ) : null}

      {["all", "recent", "archived"].includes(tab) ? (
        <>
          <OsCard className="mb-4">
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_160px_auto]">
              <div className="relative">
                <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
                <input
                  aria-label="Search assets"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search filename or description"
                  className="h-10 w-full rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] pl-9 pr-3 text-sm"
                />
              </div>
              <select
                aria-label="File type"
                value={kind}
                onChange={(event) => setKind(event.target.value)}
                className="h-10 rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-sm"
              >
                <option value="all">All file types</option>
                <option value="image">Images</option>
                <option value="video">Videos</option>
              </select>
              <div className="flex gap-2">
                <OsButton
                  variant={layout === "grid" ? "primary" : "ghost"}
                  aria-label="Grid view"
                  title="Grid view"
                  onClick={() => setLayout("grid")}
                >
                  <Grid2X2 className="size-4" />
                </OsButton>
                <OsButton
                  variant={layout === "list" ? "primary" : "ghost"}
                  aria-label="List view"
                  title="List view"
                  onClick={() => setLayout("list")}
                >
                  <List className="size-4" />
                </OsButton>
              </div>
            </div>
          </OsCard>
          <div
            onDragEnter={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              queueFiles(Array.from(event.dataTransfer.files));
            }}
            className={`mb-4 grid min-h-24 place-items-center rounded-lg border border-dashed p-5 text-center ${dragging ? "border-accent bg-accent/10" : "border-[var(--os-border)]"}`}
          >
            <div>
              <Upload className="mx-auto size-5 text-accent" />
              <p className="mt-2 text-sm">Drop JPG, PNG, WebP, AVIF, MP4, or WebM files here</p>
              <p className="text-xs text-muted-foreground">
                Multiple files accepted · 100 MB maximum per file
              </p>
            </div>
          </div>
          {isLoading ? (
            <OsCard>
              <OsEmpty message="Loading media…" />
            </OsCard>
          ) : visible.length === 0 ? (
            <OsCard>
              <OsEmpty message="No assets match this view." />
            </OsCard>
          ) : layout === "grid" ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {visible.map((item) => (
                <AssetCard
                  key={item.id}
                  item={item}
                  refs={refsFor(item)}
                  onOpen={() => setSelected(item)}
                />
              ))}
            </div>
          ) : (
            <OsCard className="divide-y divide-[var(--os-border)] p-0">
              {visible.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setSelected(item)}
                  className="grid w-full grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-3 p-3 text-left hover:bg-[var(--os-surface)]"
                >
                  {item.media_kind === "video" ? (
                    <div className="grid aspect-video place-items-center bg-background">
                      <Video className="size-5 text-accent" />
                    </div>
                  ) : (
                    <img
                      src={item.url}
                      alt={item.alt_text ?? ""}
                      className="aspect-video w-full object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm text-foreground">{item.filename}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {item.alt_text || "No description"}
                    </p>
                  </div>
                  <div className="text-right text-xs text-muted-foreground">
                    <p>{formatSize(item.size_bytes)}</p>
                    <p>{shortDate(item.created_at)}</p>
                  </div>
                </button>
              ))}
            </OsCard>
          )}
        </>
      ) : null}

      {selected ? (
        <AssetDrawer
          item={selected}
          refs={refsFor(selected)}
          archive={archive}
          saveDetails={saveDetails}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </>
  );
}

function AssetCard({
  item,
  refs,
  onOpen,
}: {
  item: MediaRow;
  refs: MediaReference[];
  onOpen: () => void;
}) {
  return (
    <button
      onClick={onOpen}
      className="overflow-hidden rounded-lg border border-[var(--os-border)] bg-[var(--os-card)] text-left hover:border-accent"
    >
      {item.media_kind === "video" ? (
        <video
          src={item.url}
          muted
          preload="metadata"
          className="aspect-video w-full bg-background object-cover"
        />
      ) : (
        <img
          src={item.url}
          alt={item.alt_text ?? ""}
          className="aspect-video w-full object-cover"
        />
      )}
      <div className="p-3">
        <div className="flex items-center gap-2">
          {item.media_kind === "video" ? (
            <Video className="size-4 text-accent" />
          ) : (
            <ImageIcon className="size-4 text-accent" />
          )}
          <p className="min-w-0 flex-1 truncate text-sm">{item.filename}</p>
        </div>
        <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
          {item.alt_text || "No description"}
        </p>
        <div className="mt-3 flex justify-between text-[10px] text-muted-foreground">
          <span>{formatSize(item.size_bytes)}</span>
          <span>
            {refs.length} use{refs.length === 1 ? "" : "s"}
          </span>
        </div>
      </div>
    </button>
  );
}

function AssetDrawer({
  item,
  refs,
  archive,
  saveDetails,
  onClose,
}: {
  item: MediaRow;
  refs: MediaReference[];
  archive: MediaArchiveMutation;
  saveDetails: MediaSaveMutation;
  onClose: () => void;
}) {
  const [filename, setFilename] = useState(item.filename);
  const [alt, setAlt] = useState(item.alt_text ?? "");
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-background/70" onClick={onClose}>
      <aside
        className="h-full w-full max-w-xl overflow-y-auto border-l border-[var(--os-border)] bg-[var(--os-card)] p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <OsSectionTitle>Asset details</OsSectionTitle>
          <OsButton variant="ghost" aria-label="Close asset details" onClick={onClose}>
            <X className="size-4" />
          </OsButton>
        </div>
        {item.media_kind === "video" ? (
          <video
            src={item.url}
            controls
            preload="metadata"
            className="mt-4 aspect-video w-full bg-background object-contain"
          />
        ) : (
          <img
            src={item.url}
            alt={item.alt_text ?? ""}
            className="mt-4 max-h-[45dvh] w-full object-contain"
          />
        )}
        <div className="mt-5 space-y-4">
          <OsInput
            label="Filename"
            value={filename}
            onChange={(event) => setFilename(event.target.value)}
          />
          <label className="block text-xs text-muted-foreground">
            Description / alt text
            <textarea
              rows={4}
              value={alt}
              onChange={(event) => setAlt(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] p-3 text-sm text-foreground"
            />
          </label>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <p>
              <span className="block text-xs text-muted-foreground">Type</span>
              {item.mime_type ?? item.media_kind}
            </p>
            <p>
              <span className="block text-xs text-muted-foreground">Size</span>
              {formatSize(item.size_bytes)}
            </p>
            <p>
              <span className="block text-xs text-muted-foreground">Uploaded</span>
              {shortDate(item.created_at)}
            </p>
            <p>
              <span className="block text-xs text-muted-foreground">Visibility</span>Public-capable
            </p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase text-muted-foreground">Known usage</p>
            {refs.length ? (
              <ul className="mt-2 space-y-2">
                {refs.map((ref, index) => (
                  <li
                    key={`${ref.type}-${ref.label}-${index}`}
                    className="rounded-lg border border-[var(--os-border)] p-2 text-sm"
                  >
                    <OsPill label={ref.type} /> <span className="ml-2">{ref.label}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                No website, journal, or frozen branding references found.
              </p>
            )}
          </div>
          <MediaProjectLinks mediaId={item.id} />
          {archive.error ? (
            <p role="alert" className="text-sm text-destructive">
              {archive.error.message}
            </p>
          ) : null}
          {saveDetails.error ? (
            <p role="alert" className="text-sm text-destructive">
              {saveDetails.error.message}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <OsButton
              disabled={saveDetails.isPending}
              onClick={() => saveDetails.mutate({ item, filename, alt })}
            >
              {saveDetails.isPending ? "Saving…" : "Save details"}
            </OsButton>
            <OsActionButton
              action={item.is_archived ? "restore" : "archive"}
              disabled={archive.isPending || (!item.is_archived && refs.length > 0)}
              title={
                !item.is_archived && refs.length ? "Remove known usage before archiving" : undefined
              }
              onClick={() => archive.mutate(item)}
            >
              {item.is_archived ? "Restore asset" : "Archive asset"}
            </OsActionButton>
          </div>
          <p className="text-xs text-muted-foreground">
            Archiving is non-destructive. Stored files are retained, and known shared assets cannot
            be archived.
          </p>
        </div>
      </aside>
    </div>
  );
}

function CollectionShell({
  title,
  items,
  message,
}: {
  title: string;
  items: string[];
  message: string;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <OsCard>
        <OsSectionTitle>{title}</OsSectionTitle>
        {items.length ? (
          <ul className="divide-y divide-[var(--os-border)]">
            {items.map((item, index) => (
              <li key={`${item}-${index}`} className="py-3 text-sm text-foreground">
                {item}
              </li>
            ))}
          </ul>
        ) : (
          <OsEmpty message="No records available." />
        )}
      </OsCard>
      <OsCard className="h-fit border-accent/30">
        <OsSectionTitle>Association pending</OsSectionTitle>
        <p className="text-sm text-muted-foreground">{message}</p>
      </OsCard>
    </div>
  );
}

function WebsitePlacements({
  data,
  onRefresh,
  userId,
}: {
  data: NonNullable<ReturnType<typeof useMediaData>["data"]>;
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
