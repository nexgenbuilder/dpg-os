import type { ProposalMeta } from "./proposal";

type ContactLike = { first_name?: string | null; last_name?: string | null } | null | undefined;
type PropertyLike =
  | { address?: string | null; city?: string | null; state?: string | null; postal_code?: string | null }
  | null
  | undefined;

export type ProposalMetaSource = {
  version: {
    version_number: number;
    status: string;
    proposal_branding: Record<string, unknown> | null;
  };
  estimate: Record<string, unknown> | null | undefined;
  lines: { line_type: string; scope_id: string; description: string; allowance_amount: number | string }[];
  descriptions: Record<string, string>;
  catalogBranding?: Record<string, unknown>;
  fallbackLogoUrl?: string;
  date?: Date;
};

/**
 * Single place that turns stored estimate rows into ProposalMeta, shared by the
 * on-screen Proposal Studio and the server PDF engine so both present identical data.
 */
export function buildProposalMeta(src: ProposalMetaSource): ProposalMeta {
  const estimate = src.estimate ?? {};
  const contact = estimate["contact"] as ContactLike;
  const company = estimate["company"] as { name?: string | null } | null | undefined;
  const property = estimate["property"] as PropertyLike;
  const branding = { ...(src.version.proposal_branding ?? src.catalogBranding ?? {}) } as Record<
    string,
    unknown
  >;
  if (!branding["logo_url"] && src.fallbackLogoUrl) branding["logo_url"] = src.fallbackLogoUrl;
  const person = [contact?.first_name, contact?.last_name].filter(Boolean).join(" ");
  return {
    estimateCode: (estimate["estimate_code"] as string) ?? "",
    estimateName: (estimate["name"] as string) ?? "",
    versionNumber: src.version.version_number,
    status: src.version.status,
    preparedFor: company?.name || person || "Client not linked",
    propertyAddress: property
      ? [property.address, property.city, property.state, property.postal_code].filter(Boolean).join(", ")
      : "",
    date: (src.date ?? new Date()).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: "America/Los_Angeles",
    }),
    customerDescriptions: src.descriptions,
    allowanceDescriptions: src.lines
      .filter((line) => line.line_type === "ALLOWANCE")
      .map((line) => ({
        scopeId: line.scope_id,
        description: line.description,
        amount: Number(line.allowance_amount),
      })),
    branding,
  };
}
