import { supabase } from "@/integrations/supabase/client";

import { bucketFor, normalizeTags, type Visibility } from "./media-rules";

export const ALLOWED_MEDIA = ["image/jpeg", "image/png", "image/webp", "image/avif", "video/mp4", "video/webm"];

export class DuplicateMediaError extends Error {
  constructor(public existing: { id: string; filename: string }) {
    super(`Already in the library as "${existing.filename}".`);
  }
}

export async function sha256Hex(file: Blob): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Retries a flaky step (weak phone signal) with short backoff; rethrows the last error. */
export async function withRetry<T>(fn: () => Promise<T>, attempts = 3, delayMs = 800): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, delayMs * 2 ** i));
    }
  }
  throw last;
}

export type UploadSettings = {
  visibility: Visibility;
  category: string;
  album: string;
  tags: string[];
  projectIds: string[];
  versionIds: string[];
};

/** Uploads one file with its destination, category, tags and links in one step. */
export async function uploadLibraryMedia(
  file: File,
  description: string,
  settings: UploadSettings,
  userId?: string,
  opts: { allowDuplicate?: boolean } = {},
) {
  if (!ALLOWED_MEDIA.includes(file.type)) throw new Error("Use JPG, PNG, WebP, AVIF, MP4 or WebM files.");
  if (file.size > 100 * 1024 * 1024) throw new Error("Files must be smaller than 100 MB.");
  const hash = await sha256Hex(file);
  if (!opts.allowDuplicate) {
    const { data: dup } = await supabase.from("media").select("id, filename").eq("content_sha256", hash).limit(1).maybeSingle();
    if (dup) throw new DuplicateMediaError(dup);
  }
  const bucket = bucketFor(settings.visibility);
  const safe = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
  const path = `library/${new Date().getUTCFullYear()}/${crypto.randomUUID()}-${safe}`;
  await withRetry(async () => {
    const { error: up } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: true });
    if (up) throw up;
  });
  const kind = file.type.startsWith("video/") ? "video" : "image";
  const { data, error } = await supabase
    .from("media")
    .insert({
      filename: file.name,
      url: settings.visibility === "public" ? "pending" : "private",
      alt_text: description.trim() || file.name.replace(/\.[^.]+$/, ""),
      mime_type: file.type,
      size_bytes: file.size,
      uploaded_by: userId ?? null,
      storage_path: path,
      storage_bucket: bucket,
      media_kind: kind,
      category: settings.category,
      tags: normalizeTags(settings.tags),
      visibility: settings.visibility,
      content_sha256: hash,
    })
    .select("id")
    .single();
  if (error) {
    await supabase.storage.from(bucket).remove([path]);
    throw error;
  }
  if (settings.visibility === "public")
    await supabase.from("media").update({ url: `/api/public/media/${data.id}` }).eq("id", data.id);
  const album = settings.album.trim() || "General";
  const linkErrors: string[] = [];
  if (settings.projectIds.length) {
    const { error: e } = await supabase.from("media_project_links").insert(
      settings.projectIds.map((project_id) => ({ media_id: data.id, project_id, album, linked_by: userId ?? null })),
    );
    if (e) linkErrors.push(`project link: ${e.message}`);
  }
  if (settings.versionIds.length) {
    const { error: e } = await supabase.from("media_proposal_links").insert(
      settings.versionIds.map((estimate_version_id) => ({ media_id: data.id, estimate_version_id })),
    );
    if (e) linkErrors.push(`proposal link: ${e.message}`);
  }
  return { id: data.id, kind, linkErrors };
}

/** Copies picked files into memory so later reads can't fail when the picker revokes access. */
export async function snapshotFiles(files: File[]) {
  const copies: File[] = [];
  const unreadable: string[] = [];
  for (const f of files) {
    try {
      const buf = await f.arrayBuffer();
      copies.push(new File([buf], f.name, { type: f.type, lastModified: f.lastModified }));
    } catch {
      unreadable.push(f.name);
    }
  }
  return { copies, unreadable };
}
