/**
 * Client-safe display names for the assistant's tools. Kept out of
 * tools.server.ts so the transcript can label a tool card without pulling
 * server code into the browser bundle.
 */
export const TOOL_LABELS: Record<string, string> = {
  business_snapshot: "Company snapshot",
  sales_pipeline: "Sales pipeline",
  project_overview: "Project status",
  project_financials: "Project money",
  material_needs: "Material needs",
  customer_history: "Customer history",
  follow_up_gaps: "Follow-up gaps",
  team_workload: "Team workload",
  create_task: "Create a task",
  send_team_message: "Send a team message",
  proposal_status: "Check proposals",
  review_estimate: "Review estimate",
  compare_versions: "Compare versions",
  change_draft_scope: "Change draft estimate",
  generate_proposal_pdf: "Generate proposal PDF",
  find_or_check_customer: "Check existing customers",
  create_customer: "Create a customer",
  create_opportunity: "Create an opportunity",
  start_bid: "Start a bid",
  log_communication: "Log a note",
  update_record_status: "Update status",
  find_media: "Find media",
  update_media: "Update media",
  open_record: "Open in workspace",
  close_workspace: "Close workspace",
  describe_open_record: "Read open record",
};

export function toolLabel(name: string | undefined): string {
  if (!name) return "Company record";
  return TOOL_LABELS[name] ?? name.replace(/_/g, " ");
}
