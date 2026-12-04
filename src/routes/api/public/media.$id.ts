import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/media/$id")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: media, error } = await supabaseAdmin
          .from("media")
          .select("storage_path, storage_bucket, filename, mime_type, is_archived, visibility")
          .eq("id", params.id)
          .maybeSingle();
        if (error || !media?.storage_path || media.is_archived || media.visibility !== "public") return new Response("Not found", { status: 404 });
        const { data, error: storageError } = await supabaseAdmin.storage.from(media.storage_bucket).download(media.storage_path);
        if (storageError || !data) return new Response("Not found", { status: 404 });
        return new Response(data, {
          headers: {
            "Content-Type": media.mime_type || "application/octet-stream",
            "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
            "Content-Disposition": `inline; filename="${encodeURIComponent(media.filename)}"`,
          },
        });
      },
    },
  },
});