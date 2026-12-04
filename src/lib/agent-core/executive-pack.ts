import { OPERATION_METADATA } from "./metadata";

export const EXECUTIVE_TOOLS = [
  {
    name: "business_snapshot",
    purpose: "Daily briefing on cash, active projects, open work and items needing attention.",
  },
  { name: "sales_pipeline", purpose: "Pipeline value, stage counts and quiet opportunities." },
  {
    name: "project_financials",
    purpose: "On-demand financial review for a named project using the DPG budget engine.",
  },
] as const;

export const EXECUTIVE_SCOPES = [
  ...new Set(
    EXECUTIVE_TOOLS.flatMap((tool) => [...OPERATION_METADATA[tool.name].scopes] as string[]),
  ),
];
