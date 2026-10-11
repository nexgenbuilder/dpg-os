import { supabase } from "@/integrations/supabase/client";

export async function uploadMedia(file: File, altText: string, userId?: string) {
  const allowed = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/avif",
    "video/mp4",
    "video/webm",
  ];
  if (!allowed.includes(file.type)) throw new Error("Use JPG, PNG, WebP, AVIF, MP4 or WebM files.");
  if (file.size > 100 * 1024 * 1024) throw new Error("Files must be smaller than 100 MB.");
  const safe = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
  const path = `${new Date().getUTCFullYear()}/${crypto.randomUUID()}-${safe}`;
  const { error: uploadError } = await supabase.storage
    .from("site-media")
    .upload(path, file, { contentType: file.type });
  if (uploadError) throw uploadError;
  const { data, error } = await supabase
    .from("media")
    .insert({
      filename: file.name,
      url: "pending",
      alt_text: altText || file.name.replace(/\.[^.]+$/, ""),
      mime_type: file.type,
      size_bytes: file.size,
      uploaded_by: userId ?? null,
      storage_path: path,
      media_kind: file.type.startsWith("video/") ? "video" : "image",
    })
    .select("id")
    .single();
  if (error) {
    await supabase.storage.from("site-media").remove([path]);
    throw error;
  }
  const url = `/api/public/media/${data.id}`;
  const { error: updateError } = await supabase.from("media").update({ url }).eq("id", data.id);
  if (updateError) {
    await Promise.all([
      supabase.from("media").delete().eq("id", data.id),
      supabase.storage.from("site-media").remove([path]),
    ]);
    throw updateError;
  }
  return { id: data.id, url, kind: file.type.startsWith("video/") ? "video" : "image" };
}
