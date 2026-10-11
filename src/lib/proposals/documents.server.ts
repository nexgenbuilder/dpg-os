import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { buildEstimateInput } from "@/lib/estimating/input";
import { buildProposal } from "@/lib/estimating/proposal";
import { buildProposalMeta } from "@/lib/estimating/proposal-meta";
import logoAsset from "@/assets/dpg-logo.png.asset.json";

import { renderProposalPdf, type ProposalTemplate } from "./pdf-template";

type Client = SupabaseClient<Database>;
export const DOCUMENT_STATUSES = ["APPROVED", "SENT", "ACCEPTED"];
const BUCKET = "proposal-documents";

/** Load the customer-safe proposal for a version using the caller's RLS-scoped client. */
export async function loadProposal(supabase: Client, versionId: string) {
  const { data: version, error } = await supabase
    .from("estimate_versions")
    .select("*")
    .eq("id", versionId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!version) throw new Error("That estimate version was not found or you cannot view it.");
  const [estimate, scopes, factorApps, settings] = await Promise.all([
    supabase
      .from("estimates")
      .select(
        "*, contact:contact_id(first_name, last_name, email), company:company_id(name), property:property_id(address, city, state, postal_code)",
      )
      .eq("id", version.estimate_id)
      .maybeSingle(),
    supabase.from("estimate_scopes").select("*").eq("version_id", versionId).order("sort_order"),
    supabase.from("estimate_factor_applications").select("*").eq("version_id", versionId).order("sort_order"),
    supabase.from("company_settings").select("setting_key, setting_value").eq("setting_key", "document_branding"),
  ]);
  for (const r of [estimate, scopes, factorApps, settings]) if (r.error) throw new Error(r.error.message);
  const scopeRows = scopes.data ?? [];
  const lines = scopeRows.length
    ? await supabase.from("estimate_cost_lines").select("*").in("scope_id", scopeRows.map((s) => s.id)).order("sort_order")
    : { data: [], error: null };
  if (lines.error) throw new Error(lines.error.message);
  const included = scopeRows.filter((s) => s.is_selected).map((s) => s.id);
  const input = buildEstimateInput(
    scopeRows as never,
    (lines.data ?? []) as never,
    (factorApps.data ?? []) as never,
    Number(version.selling_price) || 0,
    included,
  );
  const meta = buildProposalMeta({
    version: version as never,
    estimate: estimate.data as Record<string, unknown> | null,
    lines: (lines.data ?? []) as never,
    descriptions: Object.fromEntries(scopeRows.map((s) => [s.id, s.customer_description ?? ""])),
    catalogBranding: (settings.data?.[0]?.setting_value as Record<string, unknown>) ?? {},
  });
  return { version, proposal: buildProposal(input, meta) };
}

/** Only fetch logos from our own origin or https image hosts, capped in size. */
async function fetchLogo(url: string | undefined, origin: string | undefined) {
  const candidates = [url, logoAsset.url].filter(Boolean) as string[];
  for (const raw of candidates) {
    try {
      const abs = new URL(raw, origin);
      if (abs.protocol !== "https:" && !(origin && abs.origin === new URL(origin).origin)) continue;
      const res = await fetch(abs, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) continue;
      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.byteLength > 3_000_000) continue;
      if (buf[0] === 0x89 && buf[1] === 0x50) return { bytes: buf, type: "png" as const };
      if (buf[0] === 0xff && buf[1] === 0xd8) return { bytes: buf, type: "jpg" as const };
    } catch {
      /* try next */
    }
  }
  return undefined;
}

async function sha256(bytes: Uint8Array) {
  const hash = await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function generateProposalDocument(
  supabase: Client,
  userId: string,
  versionId: string,
  template: ProposalTemplate,
  origin?: string,
) {
  const { version, proposal } = await loadProposal(supabase, versionId);
  if (!DOCUMENT_STATUSES.includes(version.status))
    throw new Error("Only approved, sent or accepted versions can produce a final PDF. Approve this version first.");
  // Cover uses the white logo; the frozen branding logo (black) is only used if no white logo is available.
  const logo = await fetchLogo(logoAsset.url, origin);
  const documentId = crypto.randomUUID();
  const { bytes, pageCount } = await renderProposalPdf(proposal, { template, documentId, ...(logo ? { logo } : {}) });
  const checksum = await sha256(bytes);
  const path = `${version.estimate_id}/${versionId}/${documentId}.pdf`;
  const up = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: "application/pdf", upsert: false });
  if (up.error) throw new Error(`The PDF could not be stored: ${up.error.message}`);
  const { data, error } = await supabase
    .from("proposal_documents")
    .insert({
      id: documentId,
      estimate_id: version.estimate_id,
      version_id: versionId,
      template,
      storage_path: path,
      sha256: checksum,
      byte_size: bytes.byteLength,
      page_count: pageCount,
      created_by: userId,
    })
    .select("*")
    .single();
  if (error) throw new Error(`The PDF was stored but could not be recorded: ${error.message}`);
  await supabase.from("audit_events").insert({
    actor_id: userId,
    action: "proposal_document.generated",
    record_type: "estimate_version",
    record_id: versionId,
    record_label: `${proposal.estimateCode} v${proposal.versionNumber}`,
    new_value: `PDF ${documentId} (${template}, ${pageCount} pages, sha256 ${checksum.slice(0, 16)})`,
  });
  return data;
}

export async function signedDocumentUrl(supabase: Client, documentId: string) {
  const { data: doc, error } = await supabase
    .from("proposal_documents")
    .select("storage_path, version_id")
    .eq("id", documentId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!doc) throw new Error("Document not found or not permitted.");
  const signed = await supabase.storage.from(BUCKET).createSignedUrl(doc.storage_path, 600, {
    download: `proposal-${documentId.slice(0, 8)}.pdf`,
  });
  if (signed.error) throw new Error(signed.error.message);
  return signed.data.signedUrl;
}
