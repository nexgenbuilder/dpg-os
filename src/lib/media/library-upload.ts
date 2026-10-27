import { supabase } from "@/integrations/supabase/client";

import { bucketFor, normalizeTags, type Visibility } from "./media-rules";

export const ALLOWED_MEDIA = ["image/jpeg", "image/png", "image/webp", "image/avif", "video/mp4", "video/webm"];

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
) {
  if (!ALLOWED_MEDIA.includes(file.type)) throw new Error("Use JPG, PNG, WebP, AVIF, MP4 or WebM files.");
  if (file.size > 100 * 1024 * 1024) throw new Error("Files must be smaller than 100 MB.");
  const bucket = bucketFor(settings.visibility);
  const safe = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
  const path = `library/${new Date().getUTCFullYear()}/${crypto.randomUUID()}-${safe}`;
  const { error: up } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type });
  if (up) throw up;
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
