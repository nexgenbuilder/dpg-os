import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getTemplateSignedUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ storagePath: z.string().min(1) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: signed, error } = await context.supabase.storage
      .from("document-templates")
      .createSignedUrl(data.storagePath, 120);
    if (error || !signed?.signedUrl) {
      throw new Error(error?.message ?? "Could not create download link");
    }
    return { url: signed.signedUrl };
  });

export const registerUploadedTemplateVersion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        templateKey: z.string().min(1),
        title: z.string().min(1),
        category: z.enum(["sales", "operations", "financials", "payroll"]),
        description: z.string(),
        storagePath: z.string().min(1),
        originalFilename: z.string().min(1),
        mimeType: z.string().min(1),
        notes: z.string().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("is_admin");
    if (!isAdmin) throw new Error("Only Dave or Silvia can upload new template versions.");

    const { data: existing, error: listErr } = await context.supabase
      .from("document_templates")
      .select("id, version_number")
      .eq("template_key", data.templateKey);
    if (listErr) throw new Error(listErr.message);

    const nextVersion =
      existing && existing.length > 0
        ? Math.max(...existing.map((r) => r.version_number)) + 1
        : 1;

    const { error: deactivateErr } = await context.supabase
      .from("document_templates")
      .update({ is_active: false })
      .eq("template_key", data.templateKey)
      .eq("is_active", true);
    if (deactivateErr) throw new Error(deactivateErr.message);

    const { data: inserted, error: insertErr } = await context.supabase
      .from("document_templates")
      .insert({
        template_key: data.templateKey,
        title: data.title,
        category: data.category,
        description: data.description,
        version_number: nextVersion,
        is_active: true,
        source_type: "uploaded",
        storage_path: data.storagePath,
        original_filename: data.originalFilename,
        mime_type: data.mimeType,
        notes: data.notes ?? null,
        uploaded_by: context.userId,
      })
      .select("*")
      .single();
    if (insertErr) throw new Error(insertErr.message);
    return inserted;
  });