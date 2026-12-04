import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  canClientDecide,
  generateShareToken,
  isShareLinkExpired,
  nextStatusOnView,
  type ShareStatus,
} from "./share-rules";

export const createClientShareLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        documentType: z.enum(["estimate_proposal", "contract", "design_agreement", "material_list", "invoice"]),
        estimateVersionId: z.string().uuid().optional(),
        invoiceId: z.string().uuid().optional(),
        recipientName: z.string().optional(),
        recipientEmail: z.string().email().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const token = generateShareToken();
    const { data: row, error } = await context.supabase
      .from("client_share_links")
      .insert({
        token,
        document_type: data.documentType,
        estimate_version_id: data.estimateVersionId ?? null,
        invoice_id: data.invoiceId ?? null,
        recipient_name: data.recipientName ?? null,
        recipient_email: data.recipientEmail ?? null,
        created_by: context.userId,
      })
      .select("id, token, status, expires_at")
      .single();
    if (error) throw new Error(error.message);
    const origin = new URL(getRequest().url).origin;
    return { ...row, url: `${origin}/client/${row.token}` };
  });

export interface CustomerSafeShareView {
  id: string;
  documentType: string;
  status: ShareStatus;
  expired: boolean;
  recipientName: string | null;
  title: string;
  subtitle: string;
  totalAmount: number | null;
  items: { name: string; description: string | null; amount: number | null; badge?: string }[];
  paymentInstructions: string | null;
  decision: {
    action: string;
    signerName: string;
    signedAt: string;
    comment: string | null;
  } | null;
}

export const getClientShareView = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: z.string().min(16) }).parse(d))
  .handler(async ({ data }): Promise<CustomerSafeShareView | null> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: link, error } = await supabaseAdmin
      .from("client_share_links")
      .select("*")
      .eq("token", data.token)
      .maybeSingle();
    if (error || !link) return null;

    const nowIso = new Date().toISOString();
    const expired = isShareLinkExpired(link.expires_at);
    const nextStatus = expired ? "expired" : nextStatusOnView(link.status as ShareStatus);

    // Record the view timestamp
    const req = getRequest();
    await supabaseAdmin.from("document_views").insert({
      share_link_id: link.id,
      user_agent: req.headers.get("user-agent") ?? null,
    });
    await supabaseAdmin
      .from("client_share_links")
      .update({
        status: nextStatus,
        first_viewed_at: link.first_viewed_at ?? nowIso,
        last_viewed_at: nowIso,
        view_count: (link.view_count ?? 0) + 1,
      })
      .eq("id", link.id);

    const { data: latestSig } = await supabaseAdmin
      .from("document_signatures")
      .select("action, signer_name, signed_at, comment")
      .eq("share_link_id", link.id)
      .order("signed_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    let title = "DPG Outdoor Living Document";
    let subtitle = "Client Review";
    let totalAmount: number | null = null;
    let items: { name: string; description: string | null; amount: number | null; badge?: string }[] = [];
    let paymentInstructions: string | null = null;

    if (link.estimate_version_id) {
      const { data: ver } = await supabaseAdmin
        .from("estimate_versions")
        .select("version_number, status, estimate_id")
        .eq("id", link.estimate_version_id)
        .maybeSingle();
      const { data: scopes } = await supabaseAdmin
        .from("estimate_scopes")
        .select("name, customer_description, description, commercial_class, quantity, unit_code, sort_order")
        .eq("version_id", link.estimate_version_id)
        .order("sort_order", { ascending: true });

      title = `Estimate Proposal v${ver?.version_number ?? 1}`;
      subtitle = "Review the scope below and approve or request changes.";
      items = (scopes ?? []).map((s) => ({
        name: s.name,
        description: s.customer_description ?? s.description,
        amount: null,
        badge: s.commercial_class,
      }));
    } else if (link.invoice_id) {
      const { data: inv } = await supabaseAdmin
        .from("invoices")
        .select("invoice_number, total, due_date, payment_instructions, notes")
        .eq("id", link.invoice_id)
        .maybeSingle();
      const { data: invItems } = await supabaseAdmin
        .from("invoice_items")
        .select("description, quantity, unit_price, amount")
        .eq("invoice_id", link.invoice_id);
      title = inv ? `Invoice ${inv.invoice_number}` : "Client Invoice";
      subtitle = inv?.due_date ? `Due ${inv.due_date}` : "Payment details below";
      totalAmount = inv?.total ?? null;
      paymentInstructions = inv?.payment_instructions ?? inv?.notes ?? null;
      items = (invItems ?? []).map((i) => ({
        name: i.description,
        description: `${i.quantity} × $${Number(i.unit_price).toLocaleString()}`,
        amount: Number(i.amount),
      }));
    }

    return {
      id: link.id,
      documentType: link.document_type,
      status: nextStatus,
      expired,
      recipientName: link.recipient_name,
      title,
      subtitle,
      totalAmount,
      items,
      paymentInstructions,
      decision: latestSig
        ? {
            action: latestSig.action,
            signerName: latestSig.signer_name,
            signedAt: latestSig.signed_at,
            comment: latestSig.comment,
          }
        : null,
    };
  });

export const submitClientDecision = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        token: z.string().min(16),
        action: z.enum(["approved", "changes_requested"]),
        signerName: z.string().min(2),
        signerEmail: z.string().email().optional(),
        signatureText: z.string().optional(),
        comment: z.string().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: link, error } = await supabaseAdmin
      .from("client_share_links")
      .select("*")
      .eq("token", data.token)
      .maybeSingle();
    if (error || !link) throw new Error("This link is not valid.");
    if (!canClientDecide(link.status as ShareStatus, link.expires_at)) {
      throw new Error("This document has already been responded to or has expired.");
    }
    if (data.action === "changes_requested" && (!data.comment || data.comment.trim().length < 3)) {
      throw new Error("Please include a short note describing the changes you would like.");
    }

    const { error: sigErr } = await supabaseAdmin.from("document_signatures").insert({
      share_link_id: link.id,
      action: data.action,
      signer_name: data.signerName.trim(),
      signer_email: data.signerEmail ?? link.recipient_email ?? null,
      signature_text: data.signatureText?.trim() ?? null,
      comment: data.comment?.trim() ?? null,
    });
    if (sigErr) throw new Error(sigErr.message);

    await supabaseAdmin
      .from("client_share_links")
      .update({ status: data.action })
      .eq("id", link.id);

    return { ok: true, status: data.action };
  });