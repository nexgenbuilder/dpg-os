import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database as LiveDatabase, Json } from "@/integrations/supabase/types";

// Source contracts for tracked migrations 0039–0064, NOT evidence that they
// are applied. Keep generated types tied to production. No client is created,
// permissions changed, or feature enabled by this adapter.
type Table<Row, Insert = Partial<Row>, Update = Partial<Insert>> = {
  Row: Row; Insert: Insert; Update: Update; Relationships: [];
};
type View<Row> = { Row: Row; Relationships: [] };
type Rpc<Args, Returns> = { Args: Args; Returns: Returns };
type Stamp = { created_by: string; created_at: string };
type Release = { singleton: boolean; enabled: boolean };
type Receipt = Stamp & {
  expense_id: string; storage_path: string; sha256: string;
  reviewed: Json; duplicate_acknowledged: boolean;
};
type ReceiptDraft = {
  id: string; owner_id: string; source_sha256: string; source_mime: string;
  source_size: number; review: Json; project_id: string | null;
  attribution_chosen: boolean; category: string; revision: number;
  archived: boolean; created_at: string; updated_at: string;
  intake_assignments: Json | null;
};
type Employee = Stamp & {
  id: string; full_name: string; hourly_rate_cents: number;
  burden_bps: number; is_active: boolean;
};
type Workday = Stamp & {
  id: string; employee_id: string; work_date: string; project_id: string | null;
  scheduled_minutes: number; hourly_rate_cents: number; burden_bps: number;
  actual_minutes: number | null; confirmed_by: string | null; confirmed_at: string | null;
};
type Plan = Stamp & {
  id: string; expense_id: string; revision: number;
  expected_project_id: string | null; assignments: Json; note: string;
};
type Publication = Stamp & {
  id: string; expense_id: string; plan_id: string; revision: number; project_totals: Json;
};
type DraftReview = {
  communication_id: string; author_id: string; recipient_to: string; recipient_cc: string | null;
  subject: string; body: string; related_type: string; related_id: string;
  contact_id: string | null; reviewed_at: string;
};
type AgentTaskRequest = {
  id: string; employee_id: string; connection_id: string; connection_revision: number;
  title: string; description: string; priority: LiveDatabase["public"]["Enums"]["priority_level"];
  due_at: string; status: string; created_at: string; expires_at: string; decided_at: string | null;
};
type PendingTables = {
  agent_task_requests: Table<AgentTaskRequest, Pick<AgentTaskRequest, "id" | "employee_id" | "connection_id" | "connection_revision" | "title" | "description" | "priority" | "due_at"> & Partial<AgentTaskRequest>>;
  communication_draft_reviews: Table<DraftReview, Pick<DraftReview, "communication_id" | "author_id" | "recipient_to" | "subject" | "body" | "related_type" | "related_id"> & Partial<DraftReview>>;
  expense_receipts: Table<Receipt, Pick<Receipt, "expense_id" | "storage_path" | "sha256" | "reviewed" | "created_by"> & Partial<Receipt>>;
  expense_receipt_drafts: Table<ReceiptDraft, Pick<ReceiptDraft, "id" | "source_sha256" | "source_mime" | "source_size" | "review"> & Partial<ReceiptDraft>>;
  expense_receipt_allocation_plans: Table<Plan, Pick<Plan, "expense_id" | "revision" | "assignments" | "note"> & Partial<Plan>>;
  expense_allocation_publications: Table<Publication, Pick<Publication, "expense_id" | "plan_id"> & Partial<Publication>>;
  receipt_allocation_release: Table<Release>;
  receipt_pdf_release: Table<Release>;
  receipt_batch_recognition_release: Table<Release>;
  receipt_recognition_attempts: Table<{
    id: string; owner_id: string; draft_id: string; draft_revision: number; reserved_at: string;
  }, { draft_id: string; draft_revision: number }>;
  workforce_crews: Table<Stamp & { id:string; name:string; members:string[]; foreman:string; archived_at:string|null; archived_by:string|null },never,never>;
  workforce_employees: Table<Employee, Pick<Employee, "full_name" | "hourly_rate_cents"> & Partial<Employee>>;
  workforce_days: Table<Workday, Pick<Workday, "employee_id" | "work_date" | "scheduled_minutes"> & Partial<Workday>>;
  workforce_day_revisions: Table<Stamp & {
    id: string; day_id: string; revision: number; expected_original_actual_minutes: number | null;
    allocations: Json; reason: string;
  }, { day_id: string; revision: number; expected_original_actual_minutes: number | null; allocations: Json; reason: string }>;
  workforce_period_closes: Table<{
    id: string; period_start: string; period_end: string; reviewed_days: Json;
    review_note: string; closed_by: string; closed_at: string;
  }, { period_start: string; period_end: string; reviewed_days: Json; review_note: string }>;
  workforce_period_expense_links: Table<{
    id: string; period_id: string; expense_id: string; reviewed_expense: Json;
    note: string; linked_by: string; linked_at: string;
  }, { period_id: string; expense_id: string; reviewed_expense: Json; note: string }>;
};
type PendingViews = {
  site_agenda: View<{id:string;visit_id:string|null;revision:number;project_id:string;kind:"target"|"milestone"|"delivery"|"subcontractor";partner:string|null;subject:string;work_date:string;starts:number|null;ends:number|null;state:"open"|"planned"|"confirmed"}>;
  crew_map_sites: View<{id:string;city:string|null;property_id:string|null;status:string;revision:number;latitude:number|null;longitude:number|null}>;
  expense_project_cost_rows: View<{
    id: string; expense_id: string; project_id: string | null; amount: number;
    vendor: string; category: string; expense_date: string; receipt_url: string | null;
    allocation_revision: number;
  }>;
  expense_receipt_draft_queue: View<ReceiptDraft & { status: string; original_retained: boolean }>;
  workforce_current_days: View<{
    id: string; employee_id: string; work_date: string; hourly_rate_cents: number;
    burden_bps: number; original_actual_minutes: number | null; revision: number; allocations: Json;
  }>;
  workforce_current_allocations: View<{
    id: string; day_id: string; employee_id: string; work_date: string;
    project_id: string | null; scheduled_minutes: number; actual_minutes: number | null;
    hourly_rate_cents: number; burden_bps: number;
  }>;
};
type PostArgs = {
  _id: string; _path: string; _sha256: string; _review: Json;
  _category: string; _duplicate_ack: boolean;
};
type PendingFunctions = {
  record_site_visit: Rpc<{_visit:string;_revision:number;_project:string;_kind:string;_partner:string;_subject:string;_day:string;_starts:number;_ends:number;_state:string},number>;
  record_crew_site_pin: Rpc<{_project:string;_property:string;_city:string;_revision:number;_latitude:number|null;_longitude:number|null},number>;
  ask_personal_agent: Rpc<{action: string; p: Json}, Json>;
  record_field_fulfillment: Rpc<{p_item:string;p_revision:number;p_kind:string;p_quantity:string;p_reference:string;p_review:string}, Json>;
  field_supply_plan: Rpc<{p_list:string; p_offset:number}, Json>;
  cost_workspace: Rpc<{action: string; p: Json}, Json>;
  apply_reviewed_catalog_rate: Rpc<{
    _version_id: string; _scope_id: string; _line_id: string;
    _version_revision: string; _scope_revision: string; _line_revision: string;
    _quote: Json; _review_state: Json;
  }, string>;
  save_reviewed_communication_draft: Rpc<{
    _id: string; _type: string; _record_id: string; _contact_id: string | null;
    _to: string; _cc: string | null; _subject: string; _body: string;
  }, string>;
  read_company_receipt_command: Rpc<{ _start: string; _end: string }, Json>;
  post_reviewed_expense: Rpc<PostArgs & { _project_id: string | null }, string>;
  post_reviewed_split_expense: Rpc<PostArgs & { _assignments: Json; _draft_revision: number }, string>;
  schedule_workforce_day: Rpc<{ _employees: string[]; _date: string; _project_id: string | null; _minutes: number }, number>;
  save_reviewed_workforce_hours: Rpc<{ _plan: Json }, number>;
  save_reviewed_site_schedule: Rpc<{_employees:string[];_dates:string[];_project_id:string;_minutes:number;_rates:Json;_project_name:string;_visit:string;_day:string;_kind:string;_partner:string;_subject:string;_starts:number;_ends:number},number>;
  save_reviewed_workforce_schedule: Rpc<{ _employees: string[]; _dates: string[]; _project_id: string | null; _minutes: number; _rates: Json; _project_name: string | null }, number>;
  save_workforce_crew: Rpc<{_name:string; _members:string[]; _foreman:string},string>;
  archive_workforce_crew: Rpc<{_crew:string},boolean>;
  schedule_workforce_week: Rpc<{ _employees: string[]; _dates: string[]; _project_id: string | null; _minutes: number }, number>;
  confirm_workforce_days: Rpc<{ _ids: string[]; _minutes: number | null }, number>;
  read_workforce_period_snapshot: Rpc<{ _start: string; _end: string }, Json>;
};
// Once migrations are applied, regenerated live definitions take precedence.
type Extend<Live, Pending> = Live & Omit<Pending, keyof Live>;
export type Database = Omit<LiveDatabase, "public"> & {
  public: Omit<LiveDatabase["public"], "Tables" | "Views" | "Functions"> & {
    Tables: Extend<LiveDatabase["public"]["Tables"], PendingTables>;
    Views: Extend<LiveDatabase["public"]["Views"], PendingViews>;
    Functions: Extend<LiveDatabase["public"]["Functions"], PendingFunctions>;
  };
};
export type Tables<K extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][K]["Row"];
export function withReleaseSchema(client: SupabaseClient<LiveDatabase>): SupabaseClient<Database> {
  return client as unknown as SupabaseClient<Database>;
}