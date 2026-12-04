export const WORKSPACE_KINDS = [
  "estimate",
  "proposal",
  "invoice",
  "change_order",
  "work_order",
] as const;

export type WorkspaceRecordKind = (typeof WORKSPACE_KINDS)[number];

export type WorkspaceRecordRef = {
  kind: WorkspaceRecordKind;
  id: string;
  label?: string;
};

export const WORKSPACE_KIND_LABELS: Record<WorkspaceRecordKind, string> = {
  estimate: "Bid / Estimate",
  proposal: "Proposal",
  invoice: "Invoice",
  change_order: "Change Order",
  work_order: "Work Order",
};

const KIND_SET = new Set<string>(WORKSPACE_KINDS);

export function isWorkspaceKind(value: unknown): value is WorkspaceRecordKind {
  return typeof value === "string" && KIND_SET.has(value);
}

export function parseWorkspaceParam(raw: string | undefined | null): WorkspaceRecordRef | null {
  if (!raw || typeof raw !== "string") return null;
  const idx = raw.indexOf(":");
  if (idx <= 0) return null;
  const kind = raw.slice(0, idx).trim();
  const id = raw.slice(idx + 1).trim();
  if (!isWorkspaceKind(kind) || !id) return null;
  return { kind, id };
}

export function formatWorkspaceParam(ref: WorkspaceRecordRef | null | undefined): string {
  if (!ref) return "";
  return `${ref.kind}:${ref.id}`;
}

export function workspaceRecordKey(ref: WorkspaceRecordRef): string {
  return `${ref.kind}:${ref.id}`;
}

export function workspaceFullPageHref(ref: WorkspaceRecordRef): string {
  switch (ref.kind) {
    case "estimate":
      return `/os/estimating/${ref.id}`;
    case "proposal":
      return `/os/proposal/${ref.id}`;
    case "invoice":
      return `/os/financials`;
    case "change_order":
      return `/os/projects`;
    case "work_order":
      return `/os/work-orders`;
  }
}

/**
 * Extracts a workspace record to open from a completed Ask DPG tool output.
 * Works for both explicit `open_record` calls and write tools that create/edit records.
 */
export function extractWorkspaceRecordFromToolOutput(
  toolName: string,
  output: unknown,
): WorkspaceRecordRef | null {
  if (!output || typeof output !== "object") return null;
  const out = output as Record<string, unknown>;

  if (toolName === "open_record") {
    if (out["opened"] === true && isWorkspaceKind(out["kind"]) && typeof out["id"] === "string" && out["id"]) {
      const label = typeof out["label"] === "string" ? out["label"] : undefined;
      return label ? { kind: out["kind"], id: out["id"], label } : { kind: out["kind"], id: out["id"] };
    }
    return null;
  }

  if (toolName === "start_bid" || toolName === "change_draft_scope" || toolName === "add_cost_line" || toolName === "add_open_question") {
    const estimateId =
      typeof out["estimate_id"] === "string"
        ? out["estimate_id"]
        : typeof out["id"] === "string" && toolName === "start_bid"
          ? out["id"]
          : null;
    if (estimateId) {
      const label = typeof out["title"] === "string" ? out["title"] : undefined;
      return label ? { kind: "estimate", id: estimateId, label } : { kind: "estimate", id: estimateId };
    }
  }

  if (toolName === "generate_proposal_pdf") {
    const versionId =
      typeof out["estimate_version_id"] === "string"
        ? out["estimate_version_id"]
        : typeof out["version_id"] === "string"
          ? out["version_id"]
          : null;
    if (versionId) {
      const label = typeof out["title"] === "string" ? out["title"] : undefined;
      return label ? { kind: "proposal", id: versionId, label } : { kind: "proposal", id: versionId };
    }
  }

  return null;
}

export function isWorkspaceCloseOutput(toolName: string, output: unknown): boolean {
  if (toolName !== "close_workspace" || !output || typeof output !== "object") return false;
  return (output as Record<string, unknown>)["closed"] === true;
}