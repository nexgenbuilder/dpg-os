export const LINE_TYPES = ["MATERIAL", "LABOR", "EQUIPMENT", "OTHER", "SUBCONTRACT", "ALLOWANCE"] as const;
export type LineType = (typeof LINE_TYPES)[number];

export const RESPONSIBILITIES = ["DPG", "SUBCONTRACTOR", "CUSTOMER", "OTHER"] as const;
export type Responsibility = (typeof RESPONSIBILITIES)[number];

export const EXECUTION_METHODS = ["SELF_PERFORM", "SUBCONTRACT", "HYBRID"] as const;
export type ExecutionMethod = (typeof EXECUTION_METHODS)[number];

export const COMMERCIAL_CLASSES = ["BASE", "OPTIONAL", "ALTERNATE", "EXCLUDED"] as const;
export type CommercialClass = (typeof COMMERCIAL_CLASSES)[number];

export const VERSION_STATUSES = [
  "DRAFT",
  "IN_REVIEW",
  "APPROVED",
  "SENT",
  "SUPERSEDED",
  "ACCEPTED",
  "REJECTED",
] as const;
export type VersionStatus = (typeof VERSION_STATUSES)[number];

/** Editable statuses. Everything else is locked; ACCEPTED is permanently locked. */
export const EDITABLE_STATUSES: VersionStatus[] = ["DRAFT", "IN_REVIEW"];
export function isVersionLocked(status: VersionStatus | string): boolean {
  return !EDITABLE_STATUSES.includes(status as VersionStatus);
}

export const VERSION_STATUS_LABELS: Record<VersionStatus, string> = {
  DRAFT: "Draft",
  IN_REVIEW: "Internal Review",
  APPROVED: "Approved for Proposal",
  SENT: "Sent",
  SUPERSEDED: "Superseded",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
};

export const LINE_TYPE_LABELS: Record<LineType, string> = {
  MATERIAL: "Materials",
  LABOR: "Labor",
  EQUIPMENT: "Equipment",
  OTHER: "Other costs",
  SUBCONTRACT: "Subcontractors",
  ALLOWANCE: "Allowances",
};

export const COMMERCIAL_CLASS_LABELS: Record<CommercialClass, string> = {
  BASE: "Base",
  OPTIONAL: "Optional",
  ALTERNATE: "Alternate",
  EXCLUDED: "Excluded",
};

export const EXECUTION_METHOD_LABELS: Record<ExecutionMethod, string> = {
  SELF_PERFORM: "Self Perform",
  SUBCONTRACT: "Subcontract",
  HYBRID: "Hybrid",
};

export type FactorInput = {
  id: string;
  name: string;
  factorType: "PERCENTAGE" | "FLAT" | "UNIT_BASED";
  value: number;
  calculationMode: "ADDITIVE" | "COMPOUND";
  appliesTo: string;
};

export type CostLineInput = {
  id: string;
  lineType: LineType;
  responsibility: Responsibility;
  description: string;
  quantity: number;
  unitCode: string;
  unitCost: number;
  wasteFactor: number;
  burdenFactor: number;
  crewSize: number;
  duration: number;
  allowanceAmount: number;
  markupPercent: number;
  selectedActualCost?: number | null;
  factors: FactorInput[];
};

export type ScopeInput = {
  id: string;
  name: string;
  quantity: number;
  unitCode: string;
  executionMethod: ExecutionMethod;
  commercialClass: CommercialClass;
  lines: CostLineInput[];
  factors: FactorInput[];
};

export type EstimateInput = {
  scopes: ScopeInput[];
  projectFactors: FactorInput[];
  sellingPrice: number;
  /** Optional/alternate scopes currently selected into the priced scenario. */
  includedOptionalScopeIds?: string[];
};

export type TargetEconomics = { materials: number; labor: number; profit: number };
