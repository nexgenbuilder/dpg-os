import { checkApproval } from "./approvals";
import { matchesParsedQuery, parseMediaQuery } from "@/lib/media/media-query";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { customerCreationOutcome, scopeChangePreview } from "../estimating/bid-changes";
import { checkVoiceApproval, SENSITIVE_VOICE_TOOLS } from "./voice-confirm";

import type { AssistantContext } from "./context.server";

const DAY = 86_400_000;

/** Shape of a row returned by the report queries below. */
type Row = {
  id: string;
  name?: string;
  code?: string;
  title?: string;
  status?: string;
  stage?: string;
  priority?: string;
  city?: string;
  email?: string;
  phone?: string;
  website?: string;
  company_type?: string;
  relationship_tier?: string;
  full_name?: string;
  vendor?: string;
  category?: string;
  material_name?: string;
  unit?: string;
  notes?: string;
  invoice_number?: string;
  method?: string;
  lead_code?: string;
  first_name?: string;
  last_name?: string;
  opportunity_code?: string;
  project_code?: string;
  property_address?: string;
  current_phase?: string;
  next_action?: string;
  description?: string;
  related_type?: string;
  related_label?: string;
  assigned_to?: string;
  owner_id?: string;
  contact_id?: string;
  company_id?: string;
  project_id?: string;
  invoice_id?: string;
  estimated_value?: number | null;
  contract_value?: number | null;
  estimated_cost?: number | null;
  total?: number | null;
  amount?: number | null;
  progress?: number | null;
  quantity_required?: number | null;
  selling_price?: number | null;
  projected_cost?: number | null;
  estimated_budget?: number | null;
  probability?: number | null;
  due_date?: string | null;
  due_at?: string | null;
  payment_date?: string | null;
  expense_date?: string | null;
  issue_date?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  last_activity_at?: string | null;
  proposal_sent_at?: string | null;
  next_action_at?: string | null;
  last_contact_at?: string | null;
  last_interaction_at?: string | null;
  next_interaction_at?: string | null;
  start_date?: string | null;
  target_completion?: string | null;
  actual_completion?: string | null;
  approved_at?: string | null;
};

const num = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};
const round = (value: number) => Math.round(value * 100) / 100;
const total = (rows: Row[], key: keyof Row) =>
  round(rows.reduce((sum, row) => sum + num(row[key]), 0));
const daysSince = (value: unknown) =>
  typeof value === "string" ? Math.floor((Date.now() - new Date(value).getTime()) / DAY) : null;
const isPast = (value: unknown) =>
  typeof value === "string" && new Date(value).getTime() < Date.now();
const asRows = (data: unknown): Row[] => (Array.isArray(data) ? (data as Row[]) : []);
const like = (term: string) => `%${term.trim().replace(/[%_]/g, "")}%`;
const short = (value: unknown, max = 180) => {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  return text.length > max ? `${text.slice(0, max)}…` : text;
};

const CLOSED_STAGES = ["WON", "LOST"];
const OPEN_TASK = "OPEN";

function projectLink(row: Row) {
  return { id: row.id, label: row.name, path: `/os/projects/${row.id}` };
}

async function findProject(ctx: AssistantContext, term: string) {
  const q = like(term);
  const { data } = await ctx.supabase
    .from("projects")
    .select(
      "id, project_code, name, status, city, property_address, contract_value, estimated_cost, progress, current_phase, start_date, target_completion, actual_completion",
    )
    .or(`name.ilike.${q},project_code.ilike.${q},city.ilike.${q},property_address.ilike.${q}`)
    .order("updated_at", { ascending: false })
    .limit(6);
  return asRows(data);
}

async function findCustomer(ctx: AssistantContext, term: string) {
  const q = like(term);
  const [contacts, companies, leads] = await Promise.all([
    ctx.supabase
      .from("contacts")
      .select("id, first_name, last_name, email, phone, city, company_id, last_interaction_at, next_interaction_at")
      .or(`first_name.ilike.${q},last_name.ilike.${q},email.ilike.${q}`)
      .limit(5),
    ctx.supabase
      .from("companies")
      .select("id, name, company_type, city, website, last_interaction_at, next_interaction_at, relationship_tier")
      .ilike("name", q)
      .limit(5),
    ctx.supabase
      .from("leads")
      .select("id, lead_code, first_name, last_name, city, status, estimated_budget, created_at")
      .or(`first_name.ilike.${q},last_name.ilike.${q},lead_code.ilike.${q}`)
      .limit(5),
  ]);
  return {
    contacts: asRows(contacts.data),
    companies: asRows(companies.data),
    leads: asRows(leads.data),
  };
}


const UUID = /^[0-9a-f-]{36}$/i;
const PROJECT_TYPES = ["POOL", "DRIVEWAY", "LANDSCAPE", "PATIO_POOL_DECK", "OUTDOOR_KITCHEN", "PERGOLA_STRUCTURE", "COMPLETE_OUTDOOR_LIVING", "OTHER"];
export function projectTypes(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.map((v) => String(v).toUpperCase().replace(/[\s-]+/g, "_")).filter((v) => PROJECT_TYPES.includes(v)))];
}
export function cleanEmail(value: unknown): string | null {
  const v = typeof value === "string" ? value.trim().toLowerCase() : "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v.slice(0, 200) : null;
}
export function digits(value: unknown) {
  return typeof value === "string" ? value.replace(/\D/g, "").slice(-10) : "";
}
function newCode(prefix: string) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 36 ** 2).toString(36).toUpperCase()}`;
}
const STATUS_RULES: Record<string, { table: string; column: string; values: string[] }> = {
  lead: { table: "leads", column: "status", values: ["NEW", "CONTACTED", "QUALIFYING", "QUALIFIED", "UNQUALIFIED", "LOST"] },
  opportunity: { table: "opportunities", column: "stage", values: ["QUALIFIED", "SITE_VISIT", "DESIGN_SCOPE", "ESTIMATE", "PROPOSAL", "NEGOTIATION", "LOST"] },
  task: { table: "tasks", column: "status", values: ["OPEN", "IN_PROGRESS", "COMPLETED", "CANCELLED"] },
};
async function logAction(ctx: AssistantContext, type: string, payload: unknown, result: string) {
  await ctx.supabase.from("ai_actions").insert({ requested_by: ctx.userId, prompt: type, action_type: type, payload: payload as never, status: "EXECUTED", result });
}
type Match = { kind: "contact" | "lead"; id: string; label: string; exact: boolean; path: string };
/** Possible duplicates by email, phone (last 10 digits) or full name. */
export function rankMatches(rows: Array<Row & { kind: "contact" | "lead" }>, name: string, email: unknown, phone: unknown): Match[] {
  const e = cleanEmail(email);
  const p = digits(phone);
  const n = name.trim().toLowerCase().replace(/\s+/g, " ");
  return rows.map((r) => {
    const full = `${r.first_name ?? ""} ${r.last_name ?? ""}`.trim().toLowerCase();
    const exact = Boolean((e && r.email?.toLowerCase() === e) || (p.length >= 7 && digits(r.phone) === p) || (n && full === n));
    return { kind: r.kind, id: r.id, label: `${r.first_name ?? ""} ${r.last_name ?? ""}`.trim() + (r.email ? ` (${r.email})` : ""), exact, path: r.kind === "lead" ? `/os/leads/${r.id}` : "/os/contacts" };
  });
}
async function customerMatches(ctx: AssistantContext, name: string, email: unknown, phone: unknown) {
  const parts = short(name, 120).replace(/[%,()_]/g, "").split(" ").filter(Boolean);
  const ors: string[] = [];
  const e = cleanEmail(email);
  if (e) ors.push(`email.ilike.${e}`);
  const p = digits(phone);
  if (p.length >= 7) ors.push(`phone.ilike.%${p.slice(-4)}%`);
  if (parts.length) ors.push(`last_name.ilike.${parts[parts.length - 1]}`);
  if (!ors.length) return [];
  const [c, l] = await Promise.all([
    ctx.supabase.from("contacts").select("id, first_name, last_name, email, phone").or(ors.join(",")).limit(8),
    ctx.supabase.from("leads").select("id, first_name, last_name, email, phone").or(ors.join(",")).limit(8),
  ]);
  const rows = [...asRows(c.data).map((r) => ({ ...r, kind: "contact" as const })), ...asRows(l.data).map((r) => ({ ...r, kind: "lead" as const }))];
  return rankMatches(rows, name, email, phone).filter((m) => m.exact || parts.length > 1);
}

/**
 * One-time, 15-minute approval claim for write tools. Returns a refusal
 * message, or null when the action may run (and is now marked used).
 */
async function claimApproval(ctx: AssistantContext, toolCallId: string, tool: string): Promise<string | null> {
  const { data: row } = await ctx.supabase
    .from("ai_action_requests")
    .select("tool, user_id, expires_at, used_at")
    .eq("tool_call_id", toolCallId)
    .maybeSingle();
  const check = checkApproval(row, { tool, userId: ctx.userId });
  if (!check.ok) return check.message;
  const { data: claimed } = await ctx.supabase
    .from("ai_action_requests")
    .update({ used_at: new Date().toISOString(), outcome: "approved" })
    .eq("tool_call_id", toolCallId)
    .is("used_at", null)
    .select("id");
  if (!claimed?.length) return "This action was already approved and carried out once. It will not run again.";
  return null;
}

/**
 * Read-only business tools plus one write tool that always needs confirmation.
 * Every query runs through the caller's own session, so row-level security
 * decides what the assistant can see — never a wider admin path.
 */
export function buildBusinessTools(ctx: AssistantContext): ToolSet {
  return {
    business_snapshot: tool({
      description:
        "Company-wide snapshot for today: open pipeline, proposals awaiting response, active projects, money invoiced versus collected, overdue invoices, and overdue tasks. Use for 'what needs my attention' and general 'how are we doing' questions.",
      inputSchema: z.object({}).strict(),
      execute: async () => {
        const [opportunities, projects, invoices, payments, tasks, leads] = await Promise.all([
          ctx.supabase
            .from("opportunities")
            .select("id, name, opportunity_code, stage, estimated_value, last_activity_at, proposal_sent_at, next_action_at")
            .limit(500),
          ctx.supabase
            .from("projects")
            .select("id, name, project_code, status, contract_value, estimated_cost, progress, current_phase, target_completion")
            .limit(300),
          ctx.supabase.from("invoices").select("id, invoice_number, status, total, due_date").limit(500),
          ctx.supabase.from("payments").select("id, amount, payment_date, project_id").limit(500),
          ctx.supabase
            .from("tasks")
            .select("id, title, status, due_at, priority, assigned_to, related_type, related_id, related_label")
            .limit(500),
          ctx.supabase
            .from("leads")
            .select("id, lead_code, first_name, last_name, status, next_action_at, created_at")
            .limit(300),
        ]);

        const opps = asRows(opportunities.data);
        const open = opps.filter((row) => !CLOSED_STAGES.includes(String(row.stage)));
        const proposals = opps.filter((row) => row.stage === "PROPOSAL");
        const projRows = asRows(projects.data);
        const active = projRows.filter((row) => ["ACTIVE", "SCHEDULED", "PRECONSTRUCTION"].includes(String(row.status)));
        const invRows = asRows(invoices.data);
        const unpaid = invRows.filter((row) => ["SENT", "OVERDUE"].includes(String(row.status)));
        const taskRows = asRows(tasks.data).filter((row) => row.status === OPEN_TASK);
        const leadRows = asRows(leads.data);

        return {
          pipeline: {
            open_opportunities: open.length,
            open_value: total(open, "estimated_value"),
            proposals_awaiting_response: proposals.length,
            proposal_value: total(proposals, "estimated_value"),
          },
          projects: {
            active: active.length,
            contract_value: total(active, "contract_value"),
            estimated_cost: total(active, "estimated_cost"),
          },
          money: {
            invoiced: total(invRows, "total"),
            collected: total(asRows(payments.data), "amount"),
            outstanding: total(unpaid, "total"),
            overdue_invoices: unpaid.filter((row) => row.status === "OVERDUE" || isPast(row.due_date)).length,
          },
          work: {
            open_tasks: taskRows.length,
            overdue_tasks: taskRows.filter((row) => isPast(row.due_at)).length,
            unassigned_new_leads: leadRows.filter(
              (row) => row.status === "NEW" && !row.next_action_at,
            ).length,
          },
          attention: [
            ...unpaid
              .filter((row) => row.status === "OVERDUE" || isPast(row.due_date))
              .slice(0, 5)
              .map((row) => ({
                kind: "invoice",
                title: `Invoice ${row.invoice_number} is unpaid`,
                detail: `$${num(row.total).toLocaleString("en-US")} due ${String(row.due_date ?? "").slice(0, 10)}`,
                path: "/os/financials",
              })),
            ...taskRows
              .filter((row) => isPast(row.due_at))
              .slice(0, 5)
              .map((row) => ({
                kind: "task",
                title: short(row.title, 90),
                detail: `Overdue since ${String(row.due_at ?? "").slice(0, 10)} · ${row.priority ?? "no priority"}`,
                path: "/os/tasks",
              })),
            ...proposals
              .filter((row) => {
                const since = daysSince(row.last_activity_at);
                return since === null || since >= 14;
              })
              .slice(0, 5)
              .map((row) => ({
                kind: "opportunity",
                title: `${row.name} has been quiet`,
                detail: "Proposal stage with no activity logged recently",
                path: `/os/opportunities/${row.id}`,
              })),
          ],
        };
      },
    }),

    sales_pipeline: tool({
      description:
        "Sales pipeline by stage with counts and values, plus the opportunities that have gone quiet. Use for pipeline, forecast, proposal-follow-up and 'which proposals need attention' questions.",
      inputSchema: z.object({}).strict(),
      execute: async () => {
        const { data } = await ctx.supabase
          .from("opportunities")
          .select(
            "id, name, opportunity_code, stage, estimated_value, probability, expected_close_date, next_action, next_action_at, last_activity_at, proposal_sent_at, city",
          )
          .limit(500);
        const rows = asRows(data);
        const byStage = new Map<string, { count: number; value: number }>();
        for (const row of rows) {
          const stage = String(row.stage ?? "UNKNOWN");
          const bucket = byStage.get(stage) ?? { count: 0, value: 0 };
          bucket.count += 1;
          bucket.value += num(row.estimated_value);
          byStage.set(stage, bucket);
        }
        const open = rows.filter((row) => !CLOSED_STAGES.includes(String(row.stage)));
        const stale = open
          .filter((row) => {
            const since = daysSince(row.last_activity_at);
            return since === null || since >= 14;
          })
          .map((row) => ({
            id: row.id,
            name: row.name,
            code: row.opportunity_code,
            stage: row.stage,
            value: num(row.estimated_value),
            days_since_activity: daysSince(row.last_activity_at),
            next_action: short(row.next_action, 120) || "none recorded",
            next_action_at: String(row.next_action_at ?? "").slice(0, 10) || null,
            path: `/os/opportunities/${row.id}`,
          }))
          .slice(0, 12);
        return {
          open_opportunities: open.length,
          open_value: total(open, "estimated_value"),
          weighted_value: round(
            open.reduce((sum, row) => sum + (num(row.estimated_value) * num(row.probability)) / 100, 0),
          ),
          stages: [...byStage.entries()].map(([stage, bucket]) => ({
            stage,
            count: bucket.count,
            value: round(bucket.value),
          })),
          quiet_opportunities: stale,
        };
      },
    }),

    project_overview: tool({
      description:
        "Look up one project, or list active projects, with stage, progress, dates and value. Use when a question names a job. If the name matches more than one project, candidates are returned instead of a guess.",
      inputSchema: z.object({ project: z.string() }).strict(),
      execute: async ({ project }) => {
        if (!project.trim()) return { found: false, message: "No project name was given." };
        const matches = await findProject(ctx, project);
        if (matches.length === 0) {
          return { found: false, message: `No project matches "${short(project, 60)}".` };
        }
        if (matches.length > 1) {
          return {
            found: false,
            ambiguous: true,
            candidates: matches.map((row) => ({
              name: row.name,
              code: row.project_code,
              city: row.city,
              status: row.status,
              path: `/os/projects/${row.id}`,
            })),
            message: "More than one project matches — ask which one is meant.",
          };
        }
        const row = matches[0];
        if (!row) return { found: false, message: "That project could not be loaded." };
        const [tasks, requirements, changeOrders] = await Promise.all([
          ctx.supabase
            .from("tasks")
            .select("id, title, status, due_at, priority")
            .eq("related_type", "project")
            .eq("related_id", row.id)
            .limit(25),
          ctx.supabase
            .from("project_material_requirements")
            .select("id, material_name, unit, quantity_required")
            .eq("project_id", row.id)
            .limit(25),
          ctx.supabase
            .from("change_orders")
            .select("id, code, amount, status, description")
            .eq("project_id", row.id)
            .limit(15),
        ]);
        const taskRows = asRows(tasks.data);
        return {
          found: true,
          project: {
            id: row.id,
            name: row.name,
            code: row.project_code,
            status: row.status,
            phase: row.current_phase,
            progress: num(row.progress),
            address: short(row.property_address, 120),
            city: row.city,
            contract_value: num(row.contract_value),
            estimated_cost: num(row.estimated_cost),
            start_date: String(row.start_date ?? "").slice(0, 10) || null,
            target_completion: String(row.target_completion ?? "").slice(0, 10) || null,
            path: `/os/projects/${row.id}`,
          },
          open_tasks: taskRows
            .filter((task) => task.status === OPEN_TASK)
            .slice(0, 10)
            .map((task) => ({
              title: short(task.title, 90),
              due: String(task.due_at ?? "").slice(0, 10) || null,
              overdue: isPast(task.due_at),
            })),
          materials_listed: asRows(requirements.data).length,
          change_orders: asRows(changeOrders.data).map((order) => ({
            code: order.code,
            amount: num(order.amount),
            status: order.status,
          })),
        };
      },
    }),

    project_financials: tool({
      description:
        "Money on one project: awarded budget, costs recorded, invoiced, collected, outstanding, approved change orders and margin. Use for revenue, invoice, payment, budget and profitability questions.",
      inputSchema: z.object({ project: z.string() }).strict(),
      execute: async ({ project }) => {
        const matches = await findProject(ctx, project);
        if (matches.length === 0) return { found: false, message: `No project matches "${short(project, 60)}".` };
        if (matches.length > 1) {
          return {
            found: false,
            ambiguous: true,
            candidates: matches.map((row) => ({ name: row.name, code: row.project_code, city: row.city })),
            message: "More than one project matches — ask which one is meant.",
          };
        }
        const row = matches[0];
        if (!row) return { found: false, message: "That project could not be loaded." };
        const [budget, invoices, payments, expenses, changeOrders] = await Promise.all([
          ctx.supabase
            .from("project_original_budgets")
            .select("id, selling_price, projected_cost, created_at")
            .eq("project_id", row.id)
            .order("created_at", { ascending: false })
            .limit(1),
          ctx.supabase
            .from("invoices")
            .select("id, invoice_number, status, total, issue_date, due_date")
            .eq("project_id", row.id)
            .limit(100),
          ctx.supabase.from("payments").select("id, amount, payment_date, method").eq("project_id", row.id).limit(100),
          ctx.supabase
            .from("expenses")
            .select("id, vendor, category, amount, expense_date")
            .eq("project_id", row.id)
            .limit(200),
          ctx.supabase
            .from("change_orders")
            .select("id, code, amount, status")
            .eq("project_id", row.id)
            .limit(50),
        ]);
        const invRows = asRows(invoices.data);
        const payRows = asRows(payments.data);
        const expRows = asRows(expenses.data);
        const approvedChanges = asRows(changeOrders.data).filter((order) => order.status === "APPROVED");
        const awarded = asRows(budget.data)[0];
        const invoiced = total(invRows, "total");
        const collected = total(payRows, "amount");
        const costs = total(expRows, "amount");
        const contract = num(awarded?.selling_price ?? row.contract_value);
        return {
          found: true,
          project: { id: row.id, name: row.name, code: row.project_code, path: `/os/projects/${row.id}` },
          awarded: {
            contract_value: contract,
            projected_cost: awarded ? num(awarded.projected_cost) : null,
            has_original_budget: Boolean(awarded),
          },
          invoiced,
          collected,
          outstanding: round(invoiced - collected),
          invoices: invRows.map((inv) => ({
            number: inv.invoice_number,
            status: inv.status,
            total: num(inv.total),
            due: String(inv.due_date ?? "").slice(0, 10) || null,
          })),
          costs_recorded: costs,
          cost_lines: expRows.length,
          approved_change_orders: round(approvedChanges.reduce((sum, order) => sum + num(order.amount), 0)),
          margin: round(contract - costs),
          margin_percent: contract > 0 ? round(((contract - costs) / contract) * 100) : null,
        };
      },
    }),

    material_needs: tool({
      description:
        "Materials a project still needs, with quantities and units, straight from the project's material plan. Use for 'what materials are still needed' questions.",
      inputSchema: z.object({ project: z.string() }).strict(),
      execute: async ({ project }) => {
        const matches = await findProject(ctx, project);
        if (matches.length === 0) return { found: false, message: `No project matches "${short(project, 60)}".` };
        if (matches.length > 1) {
          return {
            found: false,
            ambiguous: true,
            candidates: matches.map((row) => ({ name: row.name, code: row.project_code })),
            message: "More than one project matches — ask which one is meant.",
          };
        }
        const row = matches[0];
        if (!row) return { found: false, message: "That project could not be loaded." };
        const { data } = await ctx.supabase
          .from("project_material_requirements")
          .select("id, material_name, unit, quantity_required, notes")
          .eq("project_id", row.id)
          .order("material_name")
          .limit(60);
        const rows = asRows(data);
        return {
          found: true,
          project: { id: row.id, name: row.name, path: `/os/projects/${row.id}` },
          line_count: rows.length,
          materials: rows.map((line) => ({
            material: short(line.material_name, 90),
            quantity: num(line.quantity_required),
            unit: line.unit,
            note: short(line.notes, 90) || null,
          })),
        };
      },
    }),

    customer_history: tool({
      description:
        "Everything known about one customer: contact details, their company, open and past opportunities, projects and money. Use for 'what happened with X' questions.",
      inputSchema: z.object({ customer: z.string() }).strict(),
      execute: async ({ customer }) => {
        if (!customer.trim()) return { found: false, message: "No customer name was given." };
        const found = await findCustomer(ctx, customer);
        const contact = found.contacts[0] ?? null;
        const company = found.companies[0] ?? null;
        if (!contact && !company && found.leads.length === 0) {
          return { found: false, message: `No customer matches "${short(customer, 60)}".` };
        }
        const label = contact
          ? `${contact.first_name ?? ""} ${contact.last_name ?? ""}`.trim()
          : String(company?.name ?? "");
        const [opportunities, projects] = await Promise.all([
          ctx.supabase
            .from("opportunities")
            .select("id, name, opportunity_code, stage, estimated_value, city, last_activity_at, next_action, next_action_at")
            .or(
              contact
                ? `contact_id.eq.${contact.id},company_id.eq.${company?.id ?? "00000000-0000-0000-0000-000000000000"}`
                : `company_id.eq.${company?.id ?? "00000000-0000-0000-0000-000000000000"}`,
            )
            .limit(20),
          ctx.supabase
            .from("projects")
            .select("id, name, project_code, status, contract_value, progress, current_phase, target_completion")
            .or(
              contact
                ? `contact_id.eq.${contact.id},company_id.eq.${company?.id ?? "00000000-0000-0000-0000-000000000000"}`
                : `company_id.eq.${company?.id ?? "00000000-0000-0000-0000-000000000000"}`,
            )
            .limit(20),
        ]);
        const oppRows = asRows(opportunities.data);
        const projRows = asRows(projects.data);
        return {
          found: true,
          customer: {
            name: label,
            email: contact?.email ?? null,
            phone: contact?.phone ?? null,
            city: contact?.city ?? company?.city ?? null,
            company: company?.name ?? null,
            last_interaction:
              String(contact?.last_interaction_at ?? company?.last_interaction_at ?? "").slice(0, 10) || null,
          },
          opportunities: oppRows.map((row) => ({
            name: row.name,
            stage: row.stage,
            value: num(row.estimated_value),
            next_action: short(row.next_action, 90) || null,
            days_since_activity: daysSince(row.last_activity_at),
            path: `/os/opportunities/${row.id}`,
          })),
          projects: projRows.map((row) => ({
            name: row.name,
            status: row.status,
            contract_value: num(row.contract_value),
            progress: num(row.progress),
            path: `/os/projects/${row.id}`,
          })),
          lifetime_value: round(
            projRows.reduce((sum, row) => sum + num(row.contract_value), 0) +
              oppRows
                .filter((row) => String(row.stage) === "WON")
                .reduce((sum, row) => sum + num(row.estimated_value), 0),
          ),
          unconverted_leads: found.leads.filter((lead) => lead.status !== "CONVERTED").length,
        };
      },
    }),

    search_team_messages: tool({
      description:
        "Search internal team chat (direct messages, groups and project threads) the user can see. Use for 'what did the team decide about…' or 'who said…' questions. Set decisions_only for decisions. Read-only; cite each result with its link. Team decisions are not customer approvals.",
      inputSchema: z
        .object({
          query: z.string().describe("Words to look for"),
          decisions_only: z.boolean().optional(),
          since_days: z.number().optional(),
        })
        .strict(),
      execute: async ({ query, decisions_only, since_days }) => {
        const q = short(query, 80).replace(/[%,()]/g, " ").trim();
        if (!q) return { ok: false, message: "What should I look for?" };
        const days = Math.min(Math.max(Math.floor(since_days ?? 180), 1), 730);
        let req = ctx.supabase
          .from("team_messages")
          .select("id, thread_id, body, author_id, is_decision, created_at")
          .is("deleted_at", null)
          .gte("created_at", new Date(Date.now() - days * DAY).toISOString())
          .order("created_at", { ascending: false })
          .limit(20);
        const words = q.split(/\s+/).filter((w) => w.length > 2).slice(0, 5);
        req = words.length ? req.or(words.map((w) => `body.ilike.%${w}%`).join(",")) : req.ilike("body", `%${q}%`);
        if (decisions_only) req = req.eq("is_decision", true);
        const { data, error } = await req;
        if (error) return { ok: false, message: error.message };
        const msgs = data ?? [];
        const threadIds = [...new Set(msgs.map((m) => m.thread_id))];
        const authorIds = [...new Set(msgs.map((m) => m.author_id))];
        const [{ data: threads }, { data: people }] = await Promise.all([
          threadIds.length ? ctx.supabase.from("team_threads").select("id, kind, title, related_label").in("id", threadIds) : Promise.resolve({ data: [] as { id: string; kind: string; title: string | null; related_label: string | null }[] }),
          authorIds.length ? ctx.supabase.from("profiles").select("id, full_name").in("id", authorIds) : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
        ]);
        const tName = new Map((threads ?? []).map((t) => [t.id, t.related_label ?? t.title ?? (t.kind === "DM" ? "Direct message" : "Group")]));
        const pName = new Map((people ?? []).map((p) => [p.id, p.full_name]));
        return {
          ok: true,
          count: msgs.length,
          results: msgs.map((m) => ({
            at: m.created_at,
            by: pName.get(m.author_id) ?? null,
            conversation: tName.get(m.thread_id) ?? null,
            text: short(m.body, 300),
            decision: m.is_decision,
            link: `/os/messages?thread=${m.thread_id}`,
          })),
          note: "Only conversations you can see. Team decisions are internal, not customer approvals. Nothing was changed.",
        };
      },
    }),

    my_briefing: tool({
      description:
        "The signed-in person's own daily briefing: their overdue and due-today tasks, unread notifications and team messages, role-specific items (lead follow-ups, bids to develop, active projects, past-due invoices) and a catch-up count of what's new since a time. Use for 'brief me', 'what's on my plate', 'what did I miss'. Read-only.",
      inputSchema: z.object({ since_hours: z.number().optional().describe("Catch-up window in hours; default 24, max 720") }).strict(),
      execute: async ({ since_hours }) => {
        const { loadBriefing } = await import("../briefing/briefing");
        const hours = Math.min(Math.max(Math.floor(since_hours ?? 24), 1), 720);
        const briefing = await loadBriefing(ctx.supabase as never, { userId: ctx.userId, roles: ctx.roles, since: Date.now() - hours * 3_600_000 });
        return { ok: true, since_hours: hours, ...briefing, note: "Built from records you can see. Nothing was changed." };
      },
    }),

    project_history: tool({
      description:
        "What has happened on one project since a date — communications, tasks, estimate versions, proposal milestones, media, change orders, materials, Ask DPG actions and audit events, from the shared project timeline. Use for 'catch me up', 'what changed' and 'what happened this week' questions about a project. Read-only.",
      inputSchema: z
        .object({
          project_id: z.string().optional(),
          project_name: z.string().optional(),
          since_days: z.number().optional().describe("How far back to look; default 14, max 180"),
        })
        .strict(),
      execute: async ({ project_id, project_name, since_days }) => {
        let projectId = project_id && /^[0-9a-f-]{36}$/i.test(project_id) ? project_id : null;
        if (!projectId && project_name?.trim()) {
          const q = short(project_name, 60).replace(/[%,()]/g, " ");
          const { data } = await ctx.supabase.from("projects").select("id, name, project_code").ilike("name", `%${q}%`).limit(5);
          const matches = (data ?? []) as { id: string; name: string; project_code: string }[];
          if (matches.length === 1) projectId = matches[0]?.id ?? null;
          else if (matches.length > 1)
            return { ok: false, message: `Several projects match "${short(project_name, 40)}": ${matches.map((m) => `${m.name} (${m.project_code})`).join(", ")}. Ask which one.` };
        }
        if (!projectId) return { ok: false, message: "Which project? Give a project name or id." };
        const { loadProjectEvents } = await import("../events/events.server");
        const bundle = await loadProjectEvents(ctx.supabase, { projectId });
        const days = Math.min(Math.max(Math.floor(since_days ?? 14), 1), 180);
        const since = Date.now() - days * DAY;
        const events = bundle.events.filter((e) => Date.parse(e.at) >= since);
        return {
          ok: true,
          project_id: projectId,
          since_days: days,
          count: events.length,
          events: events
            .slice(0, 40)
            .map((e) => ({ at: e.at, kind: e.module, title: e.title, by: e.actorName, summary: e.summary, ref: e.ref })),
          overdue_tasks: bundle.tasks
            .filter((t) => t.status !== "COMPLETED" && t.due_at && Date.parse(t.due_at) < Date.now())
            .map((t) => ({ title: t.title, due_at: t.due_at, assigned_to: t.assigned_to })),
          note: "Summaries come from real records; open the linked record for detail. Nothing was changed.",
        };
      },
    }),

    follow_up_gaps: tool({
      description:
        "Leads and opportunities whose promised follow-up is overdue or was never scheduled. Use for 'who has not been followed up with' questions.",
      inputSchema: z.object({}).strict(),
      execute: async () => {
        const [leads, opportunities] = await Promise.all([
          ctx.supabase
            .from("leads")
            .select("id, lead_code, first_name, last_name, city, status, priority, next_action, next_action_at, last_contact_at, created_at")
            .not("status", "in", "('.CONVERTED,.LOST,.UNQUALIFIED')")
            .limit(300),
          ctx.supabase
            .from("opportunities")
            .select("id, opportunity_code, name, stage, estimated_value, next_action, next_action_at, last_activity_at, city")
            .not("stage", "in", "('.WON,.LOST')")
            .limit(300),
        ]);
        const leadRows = asRows(leads.data);
        const oppRows = asRows(opportunities.data);
        const overdue = <T extends Row>(rows: T[]) =>
          rows.filter((row) => (row.next_action_at ? isPast(row.next_action_at) : true));
        return {
          leads_overdue: overdue(leadRows).length,
          opportunities_overdue: overdue(oppRows).length,
          leads: overdue(leadRows)
            .sort((a, b) => num(daysSince(b.created_at)) - num(daysSince(a.created_at)))
            .slice(0, 12)
            .map((row) => ({
              name: `${row.first_name ?? ""} ${row.last_name ?? ""}`.trim(),
              code: row.lead_code,
              city: row.city,
              status: row.status,
              priority: row.priority,
              next_action: short(row.next_action, 90) || "none recorded",
              follow_up_due: String(row.next_action_at ?? "").slice(0, 10) || "never scheduled",
              days_since_contact: daysSince(row.last_contact_at),
              path: `/os/leads/${row.id}`,
            })),
          opportunities: overdue(oppRows)
            .slice(0, 12)
            .map((row) => ({
              name: row.name,
              stage: row.stage,
              value: num(row.estimated_value),
              next_action: short(row.next_action, 90) || "none recorded",
              follow_up_due: String(row.next_action_at ?? "").slice(0, 10) || "never scheduled",
              days_since_activity: daysSince(row.last_activity_at),
              path: `/os/opportunities/${row.id}`,
            })),
        };
      },
    }),

    team_workload: tool({
      description:
        "Open work per team member with overdue counts. Use for 'what should I focus on today', 'who is carrying what' and staffing questions.",
      inputSchema: z.object({}).strict(),
      execute: async () => {
        const [tasks, profiles] = await Promise.all([
          ctx.supabase
            .from("tasks")
            .select("id, title, assigned_to, due_at, priority, status, related_type, related_label")
            .eq("status", OPEN_TASK)
            .limit(500),
          ctx.supabase.from("profiles").select("id, full_name, title").limit(50),
        ]);
        const names = new Map(asRows(profiles.data).map((row) => [String(row.id), String(row.full_name ?? "")]));
        const rows = asRows(tasks.data);
        const byPerson = new Map<string, { count: number; overdue: number; urgent: number }>();
        for (const row of rows) {
          const key = String(row.assigned_to ?? "unassigned");
          const bucket = byPerson.get(key) ?? { count: 0, overdue: 0, urgent: 0 };
          bucket.count += 1;
          if (isPast(row.due_at)) bucket.overdue += 1;
          if (["URGENT", "HIGH"].includes(String(row.priority))) bucket.urgent += 1;
          byPerson.set(key, bucket);
        }
        return {
          open_tasks: rows.length,
          overdue_tasks: rows.filter((row) => isPast(row.due_at)).length,
          people: [...byPerson.entries()]
            .map(([id, bucket]) => ({
              name: id === "unassigned" ? "Unassigned" : (names.get(id) ?? "Unknown teammate"),
              open: bucket.count,
              overdue: bucket.overdue,
              urgent_or_high: bucket.urgent,
            }))
            .sort((a, b) => b.overdue - a.overdue || b.open - a.open),
          soonest_deadlines: rows
            .filter((row) => row.due_at)
            .sort((a, b) => new Date(String(a.due_at)).getTime() - new Date(String(b.due_at)).getTime())
            .slice(0, 10)
            .map((row) => ({
              title: short(row.title, 90),
              due: String(row.due_at).slice(0, 10),
              overdue: isPast(row.due_at),
              priority: row.priority,
              who: names.get(String(row.assigned_to ?? "")) ?? "Unassigned",
              record: short(row.related_label, 60) || null,
            })),
        };
      },
    }),

    review_estimate: tool({
      description:
        "Review one estimate version: scopes, quantities, Base/Optional/Alternate/Excluded class, totals from DPG's pricing engine, and missing information. Internal cost and margin are only included for people allowed to see them. Use the version id from proposal_status.",
      inputSchema: z.object({ version_id: z.string() }).strict(),
      execute: async ({ version_id }) => {
        if (!/^[0-9a-f-]{36}$/i.test(version_id)) return { found: false, message: "That is not a valid version id." };
        const { data: version } = await ctx.supabase.from("estimate_versions").select("id, estimate_id, status, version_number, selling_price, updated_at").eq("id", version_id).maybeSingle();
        if (!version) return { found: false, message: "That version was not found or you cannot see it." };
        const { data: scopes } = await ctx.supabase.from("estimate_scopes").select("id, name, quantity, unit_code, commercial_class, execution_method, customer_description, updated_at").eq("version_id", version_id).order("sort_order");
        const { data: canCost } = await ctx.supabase.rpc("can_write", { _module: "estimating" });
        const { loadProposal } = await import("@/lib/proposals/documents.server");
        let proposal: Awaited<ReturnType<typeof loadProposal>>["proposal"] | null = null;
        try { proposal = (await loadProposal(ctx.supabase, version_id)).proposal; } catch { proposal = null; }
        const scopeIds = (scopes ?? []).map((x) => x.id);
        const { data: lines } = scopeIds.length ? await ctx.supabase.from("estimate_cost_lines").select("scope_id, unit_cost, line_type").in("scope_id", scopeIds) : { data: [] };
        const { data: questions } = await ctx.supabase.from("estimate_open_questions").select("question, status, answer, blocks_pricing").eq("version_id", version_id).limit(50);
        return {
          found: true,
          openQuestions: (questions ?? []).filter((q) => q.status === "OPEN").map((q) => ({ question: q.question, blocksPricing: q.blocks_pricing })),
          answeredQuestions: (questions ?? []).filter((q) => q.status === "ANSWERED").map((q) => ({ question: q.question, answer: q.answer })),
          estimateId: version.estimate_id,
          status: version.status,
          editable: ["DRAFT", "IN_REVIEW"].includes(version.status),
          version: version.version_number,
          basePrice: proposal?.baseContractPrice ?? null,
          ...(canCost ? { sellingPrice: Number(version.selling_price) } : {}),
          scopes: (scopes ?? []).map((x) => ({
            id: x.id,
            name: x.name,
            quantity: Number(x.quantity),
            unit: x.unit_code,
            class: x.commercial_class,
            method: x.execution_method,
            revision: x.updated_at,
            hasCustomerDescription: Boolean(x.customer_description),
            unpricedLines: (lines ?? []).filter((l) => l.scope_id === x.id && l.line_type !== "ALLOWANCE" && Number(l.unit_cost) === 0).length,
            hasLines: (lines ?? []).some((l) => l.scope_id === x.id),
          })),
          note: "Prices come only from DPG's pricing engine and price lists. If a scope has no lines or unpriced lines, ask the person to choose the rate in the estimate workspace; never invent a price.",
        };
      },
    }),

    compare_versions: tool({
      description:
        "Explain what changed between two versions of the same estimate: scopes added, removed or changed (quantity, unit, Base/Optional/Alternate/Excluded) and the customer-facing base price difference. Read-only; uses only customer-safe numbers. If older_version_id is empty, compares against the previous version number.",
      inputSchema: z.object({ version_id: z.string(), older_version_id: z.string() }).strict(),
      execute: async ({ version_id, older_version_id }) => {
        const uuid = /^[0-9a-f-]{36}$/i;
        if (!uuid.test(version_id)) return { found: false, message: "That is not a valid version id." };
        const { data: newer } = await ctx.supabase.from("estimate_versions").select("id, estimate_id, version_number, status").eq("id", version_id).maybeSingle();
        if (!newer) return { found: false, message: "That version was not found or you cannot see it." };
        let olderQ = ctx.supabase.from("estimate_versions").select("id, estimate_id, version_number, status").eq("estimate_id", newer.estimate_id);
        olderQ = uuid.test(older_version_id) ? olderQ.eq("id", older_version_id) : olderQ.lt("version_number", newer.version_number).order("version_number", { ascending: false }).limit(1);
        const { data: olderRows } = await olderQ;
        const older = olderRows?.[0];
        if (!older) return { found: false, message: "There is no earlier version of this estimate to compare with." };
        if (older.estimate_id !== newer.estimate_id) return { found: false, message: "Those versions belong to different estimates." };
        const load = async (id: string) => {
          const { data } = await ctx.supabase.from("estimate_scopes").select("name, quantity, unit_code, commercial_class").eq("version_id", id).order("sort_order");
          return (data ?? []).map((s) => ({ name: s.name, quantity: Number(s.quantity), unit: s.unit_code, commercialClass: s.commercial_class }));
        };
        const { summarizeScopeDiff } = await import("@/lib/estimating/version-comparison");
        const { loadProposal } = await import("@/lib/proposals/documents.server");
        const price = async (id: string) => {
          try { return (await loadProposal(ctx.supabase, id)).proposal.baseContractPrice; } catch { return null; }
        };
        const [a, b, pa, pb] = await Promise.all([load(older.id), load(newer.id), price(older.id), price(newer.id)]);
        return {
          found: true,
          older: { version: older.version_number, status: older.status, basePrice: pa },
          newer: { version: newer.version_number, status: newer.status, basePrice: pb },
          basePriceChange: pa != null && pb != null ? Math.round((pb - pa) * 100) / 100 : null,
          changes: summarizeScopeDiff(a, b),
          path: `/os/estimating/${newer.estimate_id}`,
        };
      },
    }),

    change_draft_scope: tool({
      description:
        "Propose one change to a DRAFT or IN_REVIEW estimate version: add a scope, set quantity, set class (BASE, OPTIONAL, ALTERNATE, EXCLUDED), rewrite the customer-facing description, or remove (marks EXCLUDED, nothing is deleted). Always shown for approval with a before → after preview. Always give the reason and the basis (VERIFIED needs a source). Approved/sent/accepted versions are locked; suggest a revision instead. New scopes start without prices; the person picks rates in the estimate workspace.",
      inputSchema: z
        .object({
          version_id: z.string(),
          scope_id: z.string(),
          action: z.enum(["add", "set_quantity", "set_class", "set_description", "remove"]),
          name: z.string(),
          quantity: z.number(),
          unit_code: z.string(),
          commercial_class: z.string(),
          customer_description: z.string(),
          expected_revision: z.string(),
          reason: z.string().describe("Why this change is proposed, in one sentence."),
          basis: z.enum(["VERIFIED", "ESTIMATED", "ASSUMPTION"]).describe("VERIFIED only when a source document or measurement backs it."),
          basis_source: z.string().describe("Where the value comes from (plan page, quote, customer statement); empty if none."),
        })
        .strict(),
      needsApproval: true,
      execute: async (args, { toolCallId }) => {
        const denied = await claimApproval(ctx, toolCallId, "change_draft_scope");
        if (denied) return { changed: false, created: false, message: denied };
        const uuid = /^[0-9a-f-]{36}$/i;
        if (!uuid.test(args.version_id)) return { changed: false, message: "That is not a valid version id." };
        const { data: version } = await ctx.supabase.from("estimate_versions").select("id, status, estimate_id").eq("id", args.version_id).maybeSingle();
        if (!version) return { changed: false, message: "That version was not found or you cannot edit it." };
        if (!["DRAFT", "IN_REVIEW"].includes(version.status))
          return { changed: false, message: `This version is ${version.status} and locked. Create a revision from the estimate page first.` };
        const { data: allowed } = await ctx.supabase.rpc("can_write", { _module: "estimating" });
        if (!allowed) return { changed: false, message: "Your role cannot change estimates." };
        const cls = ["BASE", "OPTIONAL", "ALTERNATE", "EXCLUDED"].includes(args.commercial_class.toUpperCase()) ? args.commercial_class.toUpperCase() : "BASE";
        let scopeId = args.scope_id;
        let beforeScope: Parameters<typeof scopeChangePreview>[0] = null;
        if (args.basis === "VERIFIED" && !args.basis_source.trim())
          return { changed: false, message: "A verified change needs a source. Mark it ESTIMATED or ASSUMPTION, or give the source." };
        if (args.action === "add") {
          const name = short(args.name, 120);
          if (!name) return { changed: false, message: "A new scope needs a name." };
          const { data, error } = await ctx.supabase.from("estimate_scopes").insert({
            version_id: args.version_id, name,
            quantity: Number.isFinite(args.quantity) && args.quantity > 0 ? args.quantity : 0,
            unit_code: short(args.unit_code, 12) || "LS",
            commercial_class: cls,
            customer_description: short(args.customer_description, 2000) || null,
            sort_order: 999,
          }).select("id").single();
          if (error) return { changed: false, message: short(error.message, 200) };
          scopeId = data.id;
        } else {
          if (!uuid.test(scopeId)) return { changed: false, message: "Choose which scope to change." };
          const { data: scope } = await ctx.supabase.from("estimate_scopes").select("id, version_id, updated_at, name, quantity, unit_code, commercial_class, customer_description").eq("id", scopeId).maybeSingle();
          beforeScope = scope;
          if (!scope || scope.version_id !== args.version_id) return { changed: false, message: "That scope does not belong to this version." };
          if (args.expected_revision && scope.updated_at !== args.expected_revision)
            return { changed: false, message: "This scope changed since the suggestion was made. Review it again before approving." };
          const patch =
            args.action === "set_quantity" ? (args.quantity >= 0 ? { quantity: args.quantity } : null)
            : args.action === "set_class" ? { commercial_class: cls }
            : args.action === "set_description" ? { customer_description: short(args.customer_description, 2000) }
            : { commercial_class: "EXCLUDED" };
          if (!patch) return { changed: false, message: "Quantity must be zero or more." };
          const { error } = await ctx.supabase.from("estimate_scopes").update(patch).eq("id", scopeId);
          if (error) return { changed: false, message: short(error.message, 200) };
        }
        await ctx.supabase.from("ai_actions").insert({
          requested_by: ctx.userId,
          prompt: short(`${args.action} ${args.name}`, 500),
          action_type: "change_draft_scope",
          payload: { ...args, scope_id: scopeId, changes: scopeChangePreview(beforeScope, args), kind: args.action },
          status: "EXECUTED",
          result: `Scope ${scopeId} ${args.action}`,
        });
        return {
          changed: true,
          action: args.action,
          scopeId,
          path: `/os/estimating/${version.estimate_id}`,
          next: args.action === "add" ? "Open the estimate to choose material, labor or subcontractor rates; totals recalculate in the pricing engine." : "Totals recalculate in the pricing engine.",
        };
      },
    }),

    add_open_question: tool({
      description:
        "Propose adding an open question to a bid (something DPG still needs to learn before pricing or sending, e.g. soil conditions, gas line location). Use when information is missing instead of guessing. Shown for approval first.",
      inputSchema: z.object({ version_id: z.string(), scope_id: z.string(), question: z.string(), blocks_pricing: z.boolean() }).strict(),
      needsApproval: true,
      execute: async (args, { toolCallId }) => {
        const denied = await claimApproval(ctx, toolCallId, "add_open_question");
        if (denied) return { added: false, message: denied };
        const uuid = /^[0-9a-f-]{36}$/i;
        if (!uuid.test(args.version_id)) return { added: false, message: "That is not a valid version id." };
        const { data: qVersion } = await ctx.supabase.from("estimate_versions").select("status").eq("id", args.version_id).maybeSingle();
        if (!qVersion) return { added: false, message: "That version was not found." };
        if (!["DRAFT", "IN_REVIEW"].includes(qVersion.status))
          return { added: false, message: `This version became ${qVersion.status} and is locked since the suggestion. Create a revision first.` };
        const question = short(args.question, 500);
        if (!question) return { added: false, message: "The question is empty." };
        const { data, error } = await ctx.supabase.from("estimate_open_questions").insert({
          version_id: args.version_id,
          scope_id: uuid.test(args.scope_id) ? args.scope_id : null,
          question,
          blocks_pricing: args.blocks_pricing,
          source: "AI",
        }).select("id").single();
        if (error) return { added: false, message: short(error.message, 200) };
        return { added: true, questionId: data.id };
      },
    }),

    search_bid_documents: tool({
      description:
        "Search the private project documents attached to an estimate (plans, surveys, quotes, site notes) and return passages with the document title. Cite the document title whenever you use a passage, e.g. (Site plan). If nothing matches, say the documents do not cover it; never guess.",
      inputSchema: z.object({ estimate_id: z.string(), query: z.string() }).strict(),
      execute: async ({ estimate_id, query }) => {
        if (!/^[0-9a-f-]{36}$/i.test(estimate_id)) return { found: false, message: "That is not a valid estimate id." };
        const { data: docs } = await ctx.supabase.from("bid_documents").select("id, title, kind, content_text").eq("estimate_id", estimate_id).eq("archived", false).limit(40);
        if (!docs?.length) return { found: false, message: "No documents are attached to this estimate, or your role cannot see them." };
        const { findPassages } = await import("../bid-docs/search");
        const passages = findPassages(docs, short(query, 200));
        return {
          found: passages.length > 0,
          documents: docs.map((d) => ({ title: d.title, kind: d.kind, readable: Boolean(d.content_text) })),
          passages,
          note: passages.length ? "Cite the document title next to anything you take from it." : "No passage matched. Say the documents do not cover this.",
        };
      },
    }),

    what_if_estimate: tool({
      description:
        "Run a what-if on an estimate version without saving anything: percent changes to material/labor/subcontract rates, to quantities, and optionally re-price at a markup. Results come from DPG's pricing engine. Use it to explain how a number would move; never present the result as the saved price.",
      inputSchema: z.object({
        version_id: z.string(),
        material_pct: z.number(), labor_pct: z.number(), subcontract_pct: z.number(), quantity_pct: z.number(),
        markup_percent: z.number().describe("-1 to keep the saved selling price"),
      }).strict(),
      execute: async (a) => {
        if (!/^[0-9a-f-]{36}$/i.test(a.version_id)) return { ok: false, message: "That is not a valid version id." };
        const { data: canCost } = await ctx.supabase.rpc("can_write", { _module: "estimating" });
        if (!canCost) return { ok: false, message: "Your role cannot see internal cost." };
        const { data: v } = await ctx.supabase.from("estimate_versions").select("selling_price").eq("id", a.version_id).maybeSingle();
        if (!v) return { ok: false, message: "That version was not found." };
        const { data: scopes } = await ctx.supabase.from("estimate_scopes").select("*").eq("version_id", a.version_id);
        const { data: apps } = await ctx.supabase.from("estimate_factor_applications").select("*").eq("version_id", a.version_id);
        const ids = (scopes ?? []).map((x) => x.id);
        const { data: lines } = ids.length ? await ctx.supabase.from("estimate_cost_lines").select("*").in("scope_id", ids) : { data: [] };
        const { buildEstimateInput } = await import("../estimating/input");
        const { runScenario } = await import("../estimating/scenarios");
        const input = buildEstimateInput((scopes ?? []) as never, (lines ?? []) as never, (apps ?? []) as never, Number(v.selling_price) || 0);
        const r = runScenario(input, {
          ratePct: { MATERIAL: a.material_pct, LABOR: a.labor_pct, SUBCONTRACT: a.subcontract_pct },
          quantityPct: a.quantity_pct,
          markupPercent: a.markup_percent >= 0 ? a.markup_percent : undefined,
        });
        const pick = (x: typeof r.base) => ({ projectedCost: x.projectedCost, sellingPrice: x.sellingPrice, profit: x.projectedProfit, marginPercent: x.marginPercent });
        return { ok: true, saved: pick(r.base), whatIf: pick(r.scenario), costChange: r.costDelta, priceChange: r.priceDelta, profitChange: r.profitDelta, note: "Nothing was saved. This is a what-if." };
      },
    }),

    find_vendor_prices: tool({
      description:
        "Look up current vendor prices for a material by name. Returns only saved price-list rates (vendor, unit, cost, effective and expiry dates). Use the rate_id with add_cost_line. If nothing is found, say so; never invent a price.",
      inputSchema: z.object({ material: z.string() }).strict(),
      execute: async ({ material }) => {
        const { data: allowed } = await ctx.supabase.rpc("can_write", { _module: "estimating" });
        if (!allowed) return { found: false, message: "Your role cannot see vendor prices." };
        const q = short(material, 80).replace(/[%,()]/g, " ");
        const { data: mats } = await ctx.supabase.from("materials").select("id, name, default_unit_code").ilike("name", `%${q}%`).eq("is_active", true).limit(8);
        const ids = (mats ?? []).map((m) => m.id);
        if (!ids.length) return { found: false, message: `No material matching "${material}" in the catalog.` };
        const today = new Date().toISOString().slice(0, 10);
        const { data: rates } = await ctx.supabase.from("vendor_material_rates").select("id, material_id, vendor_id, unit_code, cost_per_unit, effective_date, expiration_date, vendors(name)").in("material_id", ids).eq("is_current", true).limit(30);
        return {
          found: true,
          materials: (mats ?? []).map((m) => ({
            material_id: m.id,
            name: m.name,
            rates: (rates ?? []).filter((r) => r.material_id === m.id).map((r) => ({
              rate_id: r.id,
              vendor: (r.vendors as { name?: string } | null)?.name ?? "Vendor",
              unit: r.unit_code,
              cost: Number(r.cost_per_unit),
              effective: r.effective_date,
              expires: r.expiration_date,
              expired: Boolean(r.expiration_date && r.expiration_date < today),
            })),
          })),
          note: "Expired quotes must be called out and never used as VERIFIED.",
        };
      },
    }),

    add_cost_line: tool({
      description:
        "Propose adding one cost line to a scope in a DRAFT or IN_REVIEW version. Materials should use a rate_id from find_vendor_prices (the saved rate is used, never a typed price). Labor, subcontract and other lines are added unpriced (rate 0) for the person to price. Always give reason and basis; VERIFIED needs a current, unexpired source. Shown for approval first.",
      inputSchema: z
        .object({
          version_id: z.string(),
          scope_id: z.string(),
          line_type: z.enum(["MATERIAL", "LABOR", "EQUIPMENT", "SUBCONTRACT", "OTHER"]),
          description: z.string(),
          quantity: z.number(),
          unit_code: z.string(),
          rate_id: z.string().describe("vendor rate id from find_vendor_prices, or empty"),
          reason: z.string(),
          basis: z.enum(["VERIFIED", "ESTIMATED", "ASSUMPTION"]),
          basis_source: z.string(),
        })
        .strict(),
      needsApproval: true,
      execute: async (args, { toolCallId }) => {
        const denied = await claimApproval(ctx, toolCallId, "add_cost_line");
        if (denied) return { added: false, message: denied };
        const uuid = /^[0-9a-f-]{36}$/i;
        if (!uuid.test(args.version_id) || !uuid.test(args.scope_id)) return { added: false, message: "Choose a valid version and scope." };
        const { data: version } = await ctx.supabase.from("estimate_versions").select("status, estimate_id").eq("id", args.version_id).maybeSingle();
        if (!version) return { added: false, message: "That version was not found." };
        if (!["DRAFT", "IN_REVIEW"].includes(version.status)) return { added: false, message: `This version is ${version.status} and locked.` };
        const { data: allowed } = await ctx.supabase.rpc("can_write", { _module: "estimating" });
        if (!allowed) return { added: false, message: "Your role cannot change estimates." };
        const { data: scope } = await ctx.supabase.from("estimate_scopes").select("id, name, version_id").eq("id", args.scope_id).maybeSingle();
        if (!scope || scope.version_id !== args.version_id) return { added: false, message: "That scope does not belong to this version." };
        const plan = await planCostLine(ctx, args);
        if ("error" in plan) return { added: false, message: plan.error };
        const { data, error } = await ctx.supabase.from("estimate_cost_lines").insert({ scope_id: args.scope_id, ...plan.row, sort_order: 999 }).select("id").single();
        if (error) return { added: false, message: short(error.message, 200) };
        await ctx.supabase.from("ai_actions").insert({
          requested_by: ctx.userId,
          prompt: short(`add line ${args.description}`, 500),
          action_type: "change_draft_scope",
          payload: { version_id: args.version_id, scope_id: args.scope_id, kind: "add_line", reason: args.reason, basis: plan.row.basis, basis_source: plan.row.basis_source_ref, changes: [{ field: "Line", before: "—", after: `${plan.row.description} · ${plan.row.quantity} ${plan.row.unit_code} @ ${plan.row.unit_cost}` }] },
          status: "EXECUTED",
          result: `Line ${data.id} added`,
        });
        return { added: true, lineId: data.id, path: `/os/estimating/${version.estimate_id}`, priced: plan.row.unit_cost > 0, next: "Totals recalculate in DPG's pricing engine." };
      },
    }),

    proposal_status: tool({
      description:
        "Look up estimates and their proposal versions (status, customer-facing price, missing information, generated PDFs). Use before preparing or generating a proposal.",
      inputSchema: z.object({ search: z.string() }).strict(),
      execute: async ({ search }) => {
        const term = short(search, 60).replace(/[%,()]/g, "");
        const q = ctx.supabase.from("estimates").select("id, name, estimate_code").order("created_at", { ascending: false }).limit(5);
        const { data: ests, error } = term ? await q.or(`name.ilike.%${term}%,estimate_code.ilike.%${term}%`) : await q;
        if (error) return { found: false, message: short(error.message, 160) };
        const { loadProposal } = await import("@/lib/proposals/documents.server");
        const out = [];
        for (const e of ests ?? []) {
          const { data: versions } = await ctx.supabase.from("estimate_versions").select("id, version_number, status").eq("estimate_id", e.id).order("version_number", { ascending: false }).limit(3);
          const items = [];
          for (const v of versions ?? []) {
            let summary: Record<string, unknown> = {};
            try {
              const { proposal } = await loadProposal(ctx.supabase, v.id);
              const missing = [
                !proposal.propertyAddress && "property address",
                proposal.preparedFor === "Client not linked" && "linked client",
                !proposal.branding.license && "license number",
                !proposal.branding.terms && "terms",
                ...proposal.baseScopes.filter((x) => !x.description).map((x) => `description for ${x.name}`),
              ].filter(Boolean);
              summary = { basePrice: proposal.baseContractPrice, options: proposal.options.length, alternates: proposal.alternates.length, allowances: proposal.allowances.length, missing };
            } catch {
              summary = { unavailable: true };
            }
            const { count } = await ctx.supabase.from("proposal_documents").select("id", { count: "exact", head: true }).eq("version_id", v.id);
            items.push({ versionId: v.id, version: v.version_number, status: v.status, pdfs: count ?? 0, studio: `/os/proposal/${v.id}`, ...summary });
          }
          out.push({ estimate: e.name, code: e.estimate_code, versions: items });
        }
        return { found: out.length > 0, estimates: out };
      },
    }),

    generate_proposal_pdf: tool({
      description:
        "Generate and store the final branded PDF for an approved proposal version. Always shown for confirmation first. Only works for approved, sent or accepted versions. Never sends email.",
      inputSchema: z.object({ version_id: z.string(), label: z.string() }).strict(),
      needsApproval: true,
      execute: async ({ version_id, label }, { toolCallId }) => {
        const denied = await claimApproval(ctx, toolCallId, "generate_proposal_pdf");
        if (denied) return { changed: false, created: false, message: denied };
        if (!/^[0-9a-f-]{36}$/i.test(version_id)) return { created: false, message: "That is not a valid version id." };
        const { generateProposalDocument } = await import("@/lib/proposals/documents.server");
        let origin: string | undefined;
        try {
          const { getRequest } = await import("@tanstack/react-start/server");
          origin = new URL(getRequest().url).origin;
        } catch {
          origin = undefined;
        }
        try {
          const doc = await generateProposalDocument(ctx.supabase, ctx.userId, version_id, "luxury", origin);
          await ctx.supabase.from("ai_actions").insert({
            requested_by: ctx.userId,
            prompt: short(label, 500),
            action_type: "generate_proposal_pdf",
            payload: { version_id, document_id: doc.id },
            status: "EXECUTED",
            result: `PDF ${doc.id} (${doc.page_count} pages)`,
          });
          return { created: true, pages: doc.page_count, path: `/os/proposal/${version_id}` };
        } catch (e) {
          return { created: false, message: short((e as Error).message, 200) };
        }
      },
    }),
    send_team_message: tool({
      description:
        "Draft an internal team message for the person to approve before it is sent. Send to one teammate (to_person = their name) or to a record's team chat (record_type project/opportunity/estimate + record_id). Write the body in the user's voice, short and clear. Internal only — never a customer message or approval. Nothing is sent until approved.",
      inputSchema: z
        .object({
          to_person: z.string(),
          record_type: z.string(),
          record_id: z.string(),
          record_label: z.string(),
          body: z.string(),
        })
        .strict(),
      needsApproval: true,
      execute: async (args, { toolCallId }) => {
        const denied = await claimApproval(ctx, toolCallId, "send_team_message");
        if (denied) return { changed: false, sent: false, message: denied };
        const body = short(args.body, 4000);
        if (!body) return { sent: false, message: "The message is empty." };
        let threadId: string | null = null;
        let target = "";
        const rt = String(args.record_type ?? "").toLowerCase();
        if (["project", "opportunity", "estimate"].includes(rt) && /^[0-9a-f-]{36}$/i.test(String(args.record_id ?? ""))) {
          const { data, error } = await ctx.supabase.rpc("get_record_thread", {
            _type: rt,
            _id: args.record_id,
            _label: short(args.record_label, 120) || rt,
          });
          if (error) return { sent: false, message: `Could not open that record's chat: ${short(error.message, 160)}` };
          threadId = data as string;
          target = `${args.record_label || rt} team chat`;
        } else {
          const name = short(args.to_person, 80);
          if (!name) return { sent: false, message: "Say who the message is for, or which project." };
          const { data: people } = await ctx.supabase.from("profiles").select("id, full_name").ilike("full_name", `%${name}%`).limit(3);
          const match = (people ?? []).filter((p) => p.id !== ctx.userId);
          if (match.length !== 1)
            return { sent: false, message: match.length ? `More than one teammate matches "${name}". Use their full name.` : `No teammate named "${name}".` };
          const { data, error } = await ctx.supabase.rpc("start_direct_thread", { _other: match[0]!.id });
          if (error) return { sent: false, message: `Could not open the conversation: ${short(error.message, 160)}` };
          threadId = data as string;
          target = match[0]!.full_name;
        }
        const { data: msg, error } = await ctx.supabase
          .from("team_messages")
          .insert({ thread_id: threadId!, body })
          .select("id")
          .single();
        await ctx.supabase.from("ai_actions").insert({
          requested_by: ctx.userId,
          prompt: short(body, 500),
          action_type: "send_team_message",
          payload: { thread_id: threadId, message_id: msg?.id ?? null, to: target },
          status: error ? "FAILED" : "EXECUTED",
          result: error ? short(error.message, 200) : `Sent to ${target}`,
        });
        if (error) return { sent: false, message: `Not sent: ${short(error.message, 160)}` };
        return { sent: true, to: target, path: `/os/messages?thread=${threadId}` };
      },
    }),
    suggest_owner: tool({
      description:
        "Suggest who should own a piece of work (kind: lead, opportunity, estimate, proposal, project, field, invoice). Ranks teammates by role fit and current open/overdue tasks. Read-only; use before handing off work, then offer a create_task with assign_to.",
      inputSchema: z.object({ kind: z.string() }).strict(),
      execute: async ({ kind }) => {
        const [profiles, roles, tasks] = await Promise.all([
          ctx.supabase.from("profiles").select("id, full_name").limit(100),
          ctx.supabase.from("user_roles").select("user_id, role").limit(500),
          ctx.supabase.from("tasks").select("assigned_to, due_at").eq("status", OPEN_TASK).limit(1000),
        ]);
        const roleMap = new Map<string, string[]>();
        for (const r of roles.data ?? []) roleMap.set(String(r.user_id), [...(roleMap.get(String(r.user_id)) ?? []), String(r.role)]);
        const load = new Map<string, { open: number; overdue: number }>();
        for (const t of asRows(tasks.data)) {
          const k = String(t.assigned_to ?? "");
          const b = load.get(k) ?? { open: 0, overdue: 0 };
          b.open += 1;
          if (isPast(t.due_at)) b.overdue += 1;
          load.set(k, b);
        }
        const { suggestOwners } = await import("@/lib/team/handoff");
        const people = asRows(profiles.data).map((p) => ({
          id: String(p.id),
          name: String(p.full_name ?? "Teammate"),
          roles: roleMap.get(String(p.id)) ?? [],
          ...(load.get(String(p.id)) ?? { open: 0, overdue: 0 }),
        }));
        return {
          suggestions: suggestOwners(kind, people, ctx.userId).map((p) => ({
            name: p.name,
            role_fits: p.fits,
            open_tasks: p.open,
            overdue_tasks: p.overdue,
          })),
          note: "A suggestion only. The person decides who takes it.",
        };
      },
    }),
    my_assistant_actions: tool({
      description:
        "List what Ask DPG has done or tried for this person (approved actions, failures, rejected approvals), newest first. Use for 'what did you do for me', audits and handoff recaps.",
      inputSchema: z.object({ limit: z.number() }).strict(),
      execute: async ({ limit }) => {
        const { data } = await ctx.supabase
          .from("ai_actions")
          .select("action_type, status, result, created_at")
          .eq("requested_by", ctx.userId)
          .order("created_at", { ascending: false })
          .limit(Math.min(Math.max(Number(limit) || 20, 1), 50));
        return {
          actions: (data ?? []).map((a) => ({
            what: TOOL_LABELS[String(a.action_type)] ?? String(a.action_type),
            status: a.status,
            result: short(a.result, 140),
            when: String(a.created_at ?? "").slice(0, 16).replace("T", " "),
          })),
        };
      },
    }),
    create_task: tool({
      description:
        "Prepare a follow-up task, for the person or handed off to a teammate (assign_to = teammate's name; leave empty for the person themselves). For handoffs, put the context the new owner needs in the description. Always shown for confirmation first; nothing is saved until the person approves it.",
      inputSchema: z
        .object({
          title: z.string(),
          description: z.string(),
          task_type: z.string(),
          priority: z.string(),
          due_at: z.string(),
          related_type: z.string(),
          related_id: z.string(),
          related_label: z.string(),
          assign_to: z.string(),
        })
        .strict(),
      needsApproval: true,
      execute: async (args, { toolCallId }) => {
        const denied = await claimApproval(ctx, toolCallId, "create_task");
        if (denied) return { changed: false, created: false, message: denied };
        const title = short(args.title, 200);
        if (!title) return { created: false, message: "A task needs a title before it can be saved." };
        let assignee = ctx.userId;
        let assigneeName = "";
        const who = short(args.assign_to, 80);
        if (who) {
          const { data: people } = await ctx.supabase.from("profiles").select("id, full_name").ilike("full_name", `%${who}%`).limit(3);
          const match = people ?? [];
          if (match.length !== 1)
            return { created: false, message: match.length ? `More than one teammate matches "${who}". Use their full name.` : `No teammate named "${who}".` };
          assignee = match[0]!.id;
          assigneeName = match[0]!.full_name ?? who;
        }
        const priority = ["LOW", "MEDIUM", "HIGH", "URGENT"].includes(String(args.priority).toUpperCase())
          ? String(args.priority).toUpperCase()
          : "MEDIUM";
        const taskType = short(args.task_type, 40).toUpperCase() || "CALL";
        const relatedType = ["lead", "opportunity", "project", "invoice", "relationship"].includes(
          String(args.related_type).toLowerCase(),
        )
          ? String(args.related_type).toLowerCase()
          : null;
        const relatedId = /^[0-9a-f-]{36}$/i.test(String(args.related_id ?? "")) ? String(args.related_id) : null;
        const dueAt =
          typeof args.due_at === "string" && !Number.isNaN(Date.parse(args.due_at))
            ? new Date(args.due_at).toISOString()
            : null;

        const { data, error } = await ctx.supabase
          .from("tasks")
          .insert({
            title,
            description: short(args.description, 1000) || null,
            task_type: taskType,
            priority: priority as "LOW" | "MEDIUM" | "HIGH" | "URGENT",
            due_at: dueAt,
            status: OPEN_TASK,
            assigned_to: assignee,
            created_by: ctx.userId,
            related_type: relatedType,
            related_id: relatedId,
            related_label: relatedType ? short(args.related_label, 120) || null : null,
          })
          .select("id, title, due_at, priority, status")
          .single();
        if (error) {
          return { created: false, message: `The task could not be saved: ${short(error.message, 160)}` };
        }

        await ctx.supabase.from("ai_actions").insert({
          requested_by: ctx.userId,
          prompt: short(args.description || args.title, 500),
          action_type: "create_task",
          payload: { task_id: data.id, title, priority, due_at: dueAt, related_type: relatedType, related_id: relatedId, assigned_to: assignee },
          status: "EXECUTED",
          result: assigneeName ? `Task handed off to ${assigneeName}` : `Task ${data.id} created`,
        });

        return {
          created: true,
          task: {
            id: data.id,
            title: data.title,
            due: String(data.due_at ?? "").slice(0, 10) || "no date",
            priority: data.priority,
            path: "/os/tasks",
          },
        };
      },
    }),

    find_or_check_customer: tool({
      description:
        "Before creating a customer, check for an existing contact or lead with the same name, email or phone. Returns matches; offer an existing match before creating a duplicate.",
      inputSchema: z.object({ name: z.string(), email: z.string(), phone: z.string() }).strict(),
      execute: async ({ name, email, phone }) => {
        const matches = await customerMatches(ctx, name, email, phone);
        return { matches, hasMatch: matches.length > 0 };
      },
    }),

    create_customer: tool({
      description:
        "Create a new customer contact (first and last name required; email, phone, city, property address optional). Check find_or_check_customer first. Always shown for approval. Also creates a lead so the customer appears in the sales pipeline unless create_lead is false.",
      inputSchema: z
        .object({
          first_name: z.string(),
          last_name: z.string(),
          email: z.string(),
          phone: z.string(),
          city: z.string(),
          property_address: z.string(),
          source: z.string(),
          project_types: z.array(z.string()),
          notes: z.string(),
          create_lead: z.boolean(),
        })
        .strict(),
      needsApproval: true,
      execute: async (args, { toolCallId }) => {
        const denied = await claimApproval(ctx, toolCallId, "create_customer");
        if (denied) return { created: false, message: denied };
        const first = short(args.first_name, 80);
        const last = short(args.last_name, 80);
        if (!first || !last) return { created: false, message: "A customer needs a first and last name." };
        const dupes = await customerMatches(ctx, `${first} ${last}`, args.email, args.phone);
        const exact = dupes.find((d) => d.exact);
        if (exact) return { created: false, existing: exact, message: `A matching ${exact.kind} already exists: ${exact.label}. Use it instead of creating a duplicate.` };
        const { data: contact, error } = await ctx.supabase
          .from("contacts")
          .insert({
            first_name: first,
            last_name: last,
            email: cleanEmail(args.email),
            phone: short(args.phone, 40) || null,
            city: short(args.city, 80) || null,
            notes: short(args.notes, 1000) || null,
            contact_type: "CUSTOMER",
            owner_id: ctx.userId,
          })
          .select("id")
          .single();
        if (error) return { created: false, message: `The customer could not be saved: ${short(error.message, 160)}` };
        let leadId: string | null = null;
        let leadError: string | null = null;
        if (args.create_lead !== false) {
          const { data: lead, error: leadErr } = await ctx.supabase
            .from("leads")
            .insert({
              lead_code: newCode("LD"),
              first_name: first,
              last_name: last,
              email: cleanEmail(args.email),
              phone: short(args.phone, 40) || null,
              city: short(args.city, 80) || null,
              property_address: short(args.property_address, 200) || null,
              source: short(args.source, 60) || "Ask DPG",
              project_types: projectTypes(args.project_types) as never,
              notes: short(args.notes, 1000) || null,
              assigned_to: ctx.userId,
            } as never)
            .select("id")
            .single();
          leadId = (lead as { id?: string } | null)?.id ?? null;
          if (leadErr) leadError = short(leadErr.message, 160);
        }
        const outcome = customerCreationOutcome(contact.id, args.create_lead !== false, leadId, leadError);
        if (outcome.created === "partial") {
          await logAction(ctx, "create_customer", { contact_id: contact.id, lead_error: leadError }, `Customer ${contact.id} created; lead failed`);
          return outcome;
        }
        await logAction(ctx, "create_customer", { contact_id: contact.id, lead_id: leadId }, `Customer ${contact.id} created`);
        return {
          created: true,
          contactId: contact.id,
          leadId,
          path: leadId ? `/os/leads/${leadId}` : "/os/contacts",
          next: "To start a proposal, create an opportunity for this customer, then start a bid.",
        };
      },
    }),

    create_opportunity: tool({
      description:
        "Create a sales opportunity for an existing contact (and optional lead). Use ids from create_customer or customer_history. Always shown for approval. After it is created, offer start_bid to begin the proposal.",
      inputSchema: z
        .object({
          name: z.string(),
          contact_id: z.string(),
          lead_id: z.string(),
          property_address: z.string(),
          city: z.string(),
          project_types: z.array(z.string()),
          description: z.string(),
          estimated_value: z.number(),
        })
        .strict(),
      needsApproval: true,
      execute: async (args, { toolCallId }) => {
        const denied = await claimApproval(ctx, toolCallId, "create_opportunity");
        if (denied) return { created: false, message: denied };
        const name = short(args.name, 160);
        if (!name) return { created: false, message: "An opportunity needs a name." };
        const contactId = UUID.test(args.contact_id) ? args.contact_id : null;
        const leadId = UUID.test(args.lead_id) ? args.lead_id : null;
        if (!contactId && !leadId) return { created: false, message: "Choose which customer this opportunity is for." };
        const { data, error } = await ctx.supabase
          .from("opportunities")
          .insert({
            opportunity_code: newCode("OPP"),
            name,
            contact_id: contactId,
            lead_id: leadId,
            property_address: short(args.property_address, 200) || null,
            city: short(args.city, 80) || null,
            project_types: projectTypes(args.project_types) as never,
            description: short(args.description, 2000) || null,
            estimated_value: Number.isFinite(args.estimated_value) && args.estimated_value > 0 ? args.estimated_value : 0,
            assigned_to: ctx.userId,
          } as never)
          .select("id")
          .single();
        if (error) return { created: false, message: `The opportunity could not be saved: ${short(error.message, 160)}` };
        const id = (data as { id: string }).id;
        if (leadId) await ctx.supabase.from("leads").update({ status: "QUALIFIED" } as never).eq("id", leadId).in("status", ["NEW", "CONTACTED", "QUALIFYING"]);
        await logAction(ctx, "create_opportunity", { opportunity_id: id, contact_id: contactId, lead_id: leadId }, `Opportunity ${id} created`);
        return { created: true, opportunityId: id, path: `/os/opportunities/${id}`, next: "Offer to start a bid for it." };
      },
    }),

    start_bid: tool({
      description:
        "Start (or reopen) a Draft bid for an opportunity or project: creates the estimate and a saved bid conversation. Always shown for approval. The bid is developed in Proposal Studio and becomes a proposal only when a person approves it there.",
      inputSchema: z.object({ opportunity_id: z.string(), project_id: z.string(), name: z.string() }).strict(),
      needsApproval: true,
      execute: async (args, { toolCallId }) => {
        const denied = await claimApproval(ctx, toolCallId, "start_bid");
        if (denied) return { created: false, message: denied };
        const opp = UUID.test(args.opportunity_id) ? args.opportunity_id : null;
        const proj = UUID.test(args.project_id) ? args.project_id : null;
        if (!opp && !proj) return { created: false, message: "Choose the opportunity or project this bid is for." };
        const { data, error } = await ctx.supabase.rpc("start_bid_session" as never, {
          _version_id: null,
          _opportunity_id: opp,
          _project_id: proj,
          _name: short(args.name, 160) || null,
        } as never);
        if (error) return { created: false, message: `The bid could not be started: ${short(error.message, 160)}` };
        const row = (Array.isArray(data) ? data[0] : data) as { estimate_id: string; version_id: string; session_id: string } | null;
        if (!row) return { created: false, message: "The bid could not be started." };
        await logAction(ctx, "start_bid", { ...row }, `Bid ${row.version_id} started`);
        return {
          created: true,
          estimateId: row.estimate_id,
          versionId: row.version_id,
          path: `/os/estimating/${row.estimate_id}?version=${row.version_id}&bid=${row.session_id}`,
          next: "Add scopes with change_draft_scope (action add) using this version id.",
        };
      },
    }),

    log_communication: tool({
      description: "Record a note about a call, meeting, text or email on a lead, opportunity or project timeline. Always shown for approval. Never sends anything.",
      inputSchema: z
        .object({ related_type: z.string(), related_id: z.string(), kind: z.string(), summary: z.string() })
        .strict(),
      needsApproval: true,
      execute: async (args, { toolCallId }) => {
        const denied = await claimApproval(ctx, toolCallId, "log_communication");
        if (denied) return { created: false, message: denied };
        const type = String(args.related_type).toLowerCase();
        if (!["lead", "opportunity", "project"].includes(type) || !UUID.test(args.related_id))
          return { created: false, message: "Choose the lead, opportunity or project for this note." };
        const summary = short(args.summary, 2000);
        if (!summary) return { created: false, message: "The note is empty." };
        const { error } = await ctx.supabase.from("activities").insert({
          activity_type: short(args.kind, 30).toUpperCase() || "NOTE",
          related_type: type,
          related_id: args.related_id,
          title: short(summary, 80),
          body: summary,
          actor_id: ctx.userId,
        } as never);
        if (error) return { created: false, message: `The note could not be saved: ${short(error.message, 160)}` };
        await logAction(ctx, "log_communication", args, `Note on ${type} ${args.related_id}`);
        return { created: true };
      },
    }),

    update_record_status: tool({
      description:
        "Change a lead status (NEW, CONTACTED, QUALIFYING, QUALIFIED, UNQUALIFIED, LOST), an opportunity stage (QUALIFIED, SITE_VISIT, DESIGN_SCOPE, ESTIMATE, PROPOSAL, NEGOTIATION, LOST) or a task status (OPEN, IN_PROGRESS, COMPLETED, CANCELLED). Marking an opportunity WON happens only when a proposal is accepted. Always shown for approval.",
      inputSchema: z.object({ record_type: z.string(), record_id: z.string(), status: z.string() }).strict(),
      needsApproval: true,
      execute: async (args, { toolCallId }) => {
        const denied = await claimApproval(ctx, toolCallId, "update_record_status");
        if (denied) return { changed: false, message: denied };
        const type = String(args.record_type).toLowerCase();
        const status = String(args.status).toUpperCase();
        const allowed = STATUS_RULES[type];
        if (!allowed || !UUID.test(args.record_id)) return { changed: false, message: "Choose a lead, opportunity or task." };
        if (!allowed.values.includes(status)) return { changed: false, message: `${status} is not allowed here.` };
        const { data, error } = await ctx.supabase
          .from(allowed.table as "leads")
          .update({ [allowed.column]: status } as never)
          .eq("id", args.record_id)
          .select("id");
        if (error) return { changed: false, message: short(error.message, 160) };
        if (!data?.length) return { changed: false, message: "That record was not found or you cannot change it." };
        await logAction(ctx, "update_record_status", args, `${type} ${args.record_id} → ${status}`);
        return { changed: true, status };
      },
    }),

    find_media: tool({
      description:
        "Search the Media Studio library by words (matches filename, description and tags), optionally limited to a project, visibility (private=Internal, client=Client-shareable, public=Website) or category. Returns asset ids for update_media.",
      inputSchema: z
        .object({
          query: z.string(),
          project_id: z.string().nullable(),
          visibility: z.enum(["private", "client", "public"]).nullable(),
          category: z.string().nullable(),
        })
        .strict(),
      execute: async (args) => {
        let ids: string[] | null = null;
        if (args.project_id && UUID.test(args.project_id)) {
          const { data } = await ctx.supabase.from("media_project_links").select("media_id").eq("project_id", args.project_id);
          ids = (data ?? []).map((r) => r.media_id);
          if (!ids.length) return { count: 0, assets: [] };
        }
        let q = ctx.supabase
          .from("media")
          .select("id, filename, alt_text, tags, category, visibility, media_kind, created_at")
          .eq("is_archived", false)
          .order("created_at", { ascending: false })
          .limit(400);
        if (ids) q = q.in("id", ids);
        if (args.visibility) q = q.eq("visibility", args.visibility);
        if (args.category) q = q.eq("category", args.category.toLowerCase());
        const { data, error } = await q;
        if (error) return { count: 0, message: short(error.message, 160) };
        const parsed = parseMediaQuery(args.query);
        const hits = (data ?? []).filter((m) => matchesParsedQuery({ ...m, tags: m.tags ?? [] }, parsed));
        return {
          count: hits.length,
          assets: hits.slice(0, 20).map((m) => ({
            id: m.id, filename: m.filename, description: m.alt_text, tags: m.tags, category: m.category,
            visibility: m.visibility, kind: m.media_kind, uploaded: m.created_at.slice(0, 10),
          })),
          open: "/os/media",
        };
      },
    }),

    update_media: tool({
      description:
        "Change Media Studio assets: add tags, assign to a project, attach to a proposal (estimate version id), or change visibility (private=Internal, client=Client-shareable, public=Website). Always shown for approval. Making something public on the website must be stated clearly in the read-back.",
      inputSchema: z
        .object({
          media_ids: z.array(z.string()),
          add_tags: z.array(z.string()).nullable(),
          project_id: z.string().nullable(),
          estimate_version_id: z.string().nullable(),
          visibility: z.enum(["private", "client", "public"]).nullable(),
        })
        .strict(),
      needsApproval: true,
      execute: async (args, { toolCallId }) => {
        const denied = await claimApproval(ctx, toolCallId, "update_media");
        if (denied) return { changed: false, message: denied };
        const ids = args.media_ids.filter((id) => UUID.test(id)).slice(0, 50);
        if (!ids.length) return { changed: false, message: "Choose the assets first (use find_media)." };
        const problems: string[] = [];
        const { data: rows } = await ctx.supabase.from("media").select("id, tags, visibility").in("id", ids);
        for (const m of rows ?? []) {
          const patch: Record<string, unknown> = {};
          if (args.add_tags?.length) {
            const tags = [...(m.tags ?? [])];
            for (const t of args.add_tags) {
              const v = t.trim().toLowerCase().slice(0, 40);
              if (v && !tags.includes(v)) tags.push(v);
            }
            patch["tags"] = tags.slice(0, 20);
          }
          if (args.visibility && args.visibility !== m.visibility) {
            if (m.visibility === "public") {
              const { count } = await ctx.supabase.from("site_media_placements").select("id", { count: "exact", head: true }).eq("media_id", m.id);
              if (count) { problems.push(`${m.id}: used on the website`); continue; }
            }
            patch["visibility"] = args.visibility;
            patch["url"] = args.visibility === "public" ? `/api/public/media/${m.id}` : "private";
          }
          if (Object.keys(patch).length) {
            const { error } = await ctx.supabase.from("media").update(patch as never).eq("id", m.id);
            if (error) problems.push(`${m.id}: ${short(error.message, 100)}`);
          }
          if (args.project_id && UUID.test(args.project_id)) {
            const { error } = await ctx.supabase.from("media_project_links").insert({ media_id: m.id, project_id: args.project_id, linked_by: ctx.userId });
            if (error && !/duplicate/i.test(error.message)) problems.push(`${m.id}: ${short(error.message, 100)}`);
          }
          if (args.estimate_version_id && UUID.test(args.estimate_version_id)) {
            const { error } = await ctx.supabase.from("media_proposal_links").insert({ media_id: m.id, estimate_version_id: args.estimate_version_id });
            if (error && !/duplicate/i.test(error.message)) problems.push(`${m.id}: ${short(error.message, 100)}`);
          }
        }
        await logAction(ctx, "update_media", args, `Updated ${rows?.length ?? 0} media assets`);
        return { changed: (rows?.length ?? 0) > problems.length, updated: rows?.length ?? 0, problems };
      },
    }),
    open_record: tool({
      description:
        "Open an estimate/bid, proposal, invoice, change order or work order in the split-screen workspace beside the chat. If more than one record matches, returns the candidates so you can ask which one they meant.",
      inputSchema: z.object({
        kind: z.enum(["estimate", "proposal", "invoice", "change_order", "work_order"]).optional(),
        query: z.string().min(1).max(160).describe("Name, code, number, customer or UUID to search for"),
      }),
      execute: async ({ kind, query }) => {
        const q = query.trim();
        const qLower = q.toLowerCase();
        const isUuid = UUID.test(q);
        type Candidate = { kind: "estimate" | "proposal" | "invoice" | "change_order" | "work_order"; id: string; label: string; status: string };
        const matches: Candidate[] = [];

        if (!kind || kind === "estimate") {
          const req = ctx.supabase.from("estimates").select("id, name, estimate_code").eq("is_archived", false).order("updated_at", { ascending: false }).limit(25);
          const { data } = isUuid ? await req.eq("id", q) : await req;
          for (const row of data ?? []) {
            const label = `${row.estimate_code} · ${row.name}`;
            if (isUuid || label.toLowerCase().includes(qLower)) {
              matches.push({ kind: "estimate", id: row.id, label, status: "estimate" });
            }
          }
        }
        if (!kind || kind === "proposal") {
          const req = ctx.supabase.from("estimate_versions").select("id, version_number, status, estimates(name, estimate_code)").order("updated_at", { ascending: false }).limit(25);
          const { data } = isUuid ? await req.eq("id", q) : await req;
          for (const row of data ?? []) {
            const est = row.estimates as unknown as { name?: string; estimate_code?: string } | null;
            const label = `${est?.name ?? "Proposal"} v${row.version_number}`;
            if (isUuid || label.toLowerCase().includes(qLower) || (est?.estimate_code ?? "").toLowerCase().includes(qLower)) {
              matches.push({ kind: "proposal", id: row.id, label, status: String(row.status) });
            }
          }
        }
        if (!kind || kind === "invoice") {
          const req = ctx.supabase.from("invoices").select("id, invoice_number, milestone, status").order("issue_date", { ascending: false }).limit(25);
          const { data } = isUuid ? await req.eq("id", q) : await req;
          for (const row of data ?? []) {
            const label = `${row.invoice_number}${row.milestone ? ` · ${row.milestone}` : ""}`;
            if (isUuid || label.toLowerCase().includes(qLower)) {
              matches.push({ kind: "invoice", id: row.id, label, status: String(row.status) });
            }
          }
        }
        if (!kind || kind === "change_order") {
          const req = ctx.supabase.from("change_orders").select("id, code, description, status").order("created_at", { ascending: false }).limit(25);
          const { data } = isUuid ? await req.eq("id", q) : await req;
          for (const row of data ?? []) {
            const label = `${row.code}${row.description ? ` · ${row.description.slice(0, 50)}` : ""}`;
            if (isUuid || label.toLowerCase().includes(qLower)) {
              matches.push({ kind: "change_order", id: row.id, label, status: String(row.status) });
            }
          }
        }
        if (!kind || kind === "work_order") {
          const req = ctx.supabase.from("work_orders").select("id, work_order_number, title, status").order("updated_at", { ascending: false }).limit(25);
          const { data } = isUuid ? await req.eq("id", q) : await req;
          for (const row of data ?? []) {
            const label = `${row.work_order_number} · ${row.title}`;
            if (isUuid || label.toLowerCase().includes(qLower)) {
              matches.push({ kind: "work_order", id: row.id, label, status: String(row.status) });
            }
          }
        }

        if (matches.length === 0) {
          return { opened: false, message: `No matching ${kind ? kind.replace("_", " ") : "record"} found for "${q}".` };
        }
        if (matches.length > 1) {
          const exact = matches.filter((m) => m.label.toLowerCase() === qLower || m.id === q);
          if (exact.length === 1 && exact[0]) {
            const pick = exact[0];
            ctx.onWorkspaceEvent?.({ type: "open", kind: pick.kind, id: pick.id, label: pick.label });
            return { opened: true, kind: pick.kind, id: pick.id, label: pick.label, status: pick.status };
          }
          return { opened: false, ambiguous: true, matches: matches.slice(0, 6) };
        }
        const pick = matches[0]!;
        ctx.onWorkspaceEvent?.({ type: "open", kind: pick.kind, id: pick.id, label: pick.label });
        return { opened: true, kind: pick.kind, id: pick.id, label: pick.label, status: pick.status };
      },
    }),
    close_workspace: tool({
      description: "Close the split-screen workspace pane beside the chat.",
      inputSchema: z.object({}),
      execute: async () => {
        ctx.onWorkspaceEvent?.({ type: "close" });
        return { closed: true };
      },
    }),
    describe_open_record: tool({
      description:
        "Read a concise summary (status, totals, line count, key details) of the record currently open in the split-screen workspace, or a specific record by kind and id.",
      inputSchema: z.object({
        kind: z.enum(["estimate", "proposal", "invoice", "change_order", "work_order"]).optional(),
        id: z.string().optional(),
      }),
      execute: async ({ kind, id }) => {
        const targetKind = kind ?? ctx.openWorkspace?.kind;
        const targetId = id ?? ctx.openWorkspace?.id;
        if (!targetKind || !targetId || !UUID.test(targetId)) {
          return { found: false, message: "No record is currently open in the workspace." };
        }
        if (targetKind === "estimate") {
          const { data: est } = await ctx.supabase.from("estimates").select("id, name, estimate_code").eq("id", targetId).maybeSingle();
          if (!est) return { found: false, message: "Estimate not found." };
          const { data: versions } = await ctx.supabase
            .from("estimate_versions")
            .select("id, version_number, status")
            .eq("estimate_id", targetId)
            .order("version_number", { ascending: false })
            .limit(3);
          const latest = versions?.[0];
          const { count } = latest
            ? await ctx.supabase.from("estimate_scopes").select("id", { count: "exact", head: true }).eq("version_id", latest.id)
            : { count: 0 };
          return { found: true, kind: "estimate", id: est.id, label: `${est.estimate_code} · ${est.name}`, latest_version: latest ?? null, scope_count: count ?? 0 };
        }
        if (targetKind === "proposal") {
          const { data: ver } = await ctx.supabase
            .from("estimate_versions")
            .select("id, estimate_id, version_number, status, estimates(name, estimate_code)")
            .eq("id", targetId)
            .maybeSingle();
          if (!ver) return { found: false, message: "Proposal version not found." };
          const est = ver.estimates as unknown as { name?: string; estimate_code?: string } | null;
          return { found: true, kind: "proposal", id: ver.id, label: `${est?.name ?? "Proposal"} v${ver.version_number}`, status: ver.status };
        }
        if (targetKind === "invoice") {
          const { data: inv } = await ctx.supabase
            .from("invoices")
            .select("id, invoice_number, status, subtotal, tax, total, due_date, milestone, notes")
            .eq("id", targetId)
            .maybeSingle();
          if (!inv) return { found: false, message: "Invoice not found." };
          return { found: true, kind: "invoice", ...inv };
        }
        if (targetKind === "change_order") {
          const { data: co } = await ctx.supabase
            .from("change_orders")
            .select("id, code, description, status, amount, project_id, cost_notes")
            .eq("id", targetId)
            .maybeSingle();
          if (!co) return { found: false, message: "Change order not found." };
          return { found: true, kind: "change_order", ...co };
        }
        const { data: wo } = await ctx.supabase
          .from("work_orders")
          .select("id, work_order_number, title, status, scope_summary, due_date, project_id")
          .eq("id", targetId)
          .maybeSingle();
        if (!wo) return { found: false, message: "Work order not found." };
        return { found: true, kind: "work_order", ...wo };
      },
    }),
  };
}

export const TOOL_LABELS: Record<string, string> = {
  business_snapshot: "Company snapshot",
  sales_pipeline: "Sales pipeline",
  project_overview: "Project status",
  project_financials: "Project money",
  material_needs: "Material needs",
  customer_history: "Customer history",
  project_history: "Project history",
  search_team_messages: "Search team messages",
  follow_up_gaps: "Follow-up gaps",
  team_workload: "Team workload",
  create_task: "Create a task",
  proposal_status: "Check proposals",
  review_estimate: "Review estimate",
  change_draft_scope: "Change draft estimate",
  find_vendor_prices: "Vendor prices",
  what_if_estimate: "What-if pricing",
  search_bid_documents: "Search project documents",
  add_open_question: "Add an open question",
  add_cost_line: "Add a cost line",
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

/** Tools that save or change something; they always need an on-screen approval. */
export const WRITE_TOOLS = ["create_task", "change_draft_scope", "add_cost_line", "add_open_question", "generate_proposal_pdf", "create_customer", "create_opportunity", "start_bid", "log_communication", "update_record_status", "update_media"] as const;
export type WriteToolName = (typeof WRITE_TOOLS)[number];

export type ProposedAction = { id: string; tool: WriteToolName; label: string; args: Record<string, unknown> };

/**
 * Voice versions of the write tools: same inputs, but they only record a
 * proposal and show an approval card on screen. Nothing runs from speech alone.
 */
export function buildVoiceProposalTools(ctx: AssistantContext, conversationId: string | undefined, onProposed: (action: ProposedAction) => void): ToolSet {
  const all = buildBusinessTools(ctx);
  const out: ToolSet = {};
  for (const name of WRITE_TOOLS) {
    const base = all[name] as { description?: string; inputSchema: never };
    out[name] = tool({
      description: `${base.description ?? ""} In a voice call this puts an approval card on the person's screen. Read back exactly what will happen, then say they can tap Approve, or, if hands-free is on, say "approve" or "cancel".${SENSITIVE_VOICE_TOOLS.has(name) ? " This one affects pricing, so after they say approve, ask them to confirm once more." : ""} Never claim it is done until they approve.`,
      inputSchema: base.inputSchema,
      execute: async (args: Record<string, unknown>) => {
        const id = `voice_${crypto.randomUUID()}`;
        const { error } = await ctx.supabase.from("ai_action_requests").insert({
          tool_call_id: id, tool: name, user_id: ctx.userId, conversation_id: conversationId ?? null, args: args as never, source: "voice",
        });
        if (error) return { proposed: false, message: "The approval card could not be created." };
        onProposed({ id, tool: name, label: TOOL_LABELS[name] ?? name, args });
        return { proposed: true, message: "Shown on screen. Nothing is saved until they tap Approve (within 15 minutes)." };
      },
    }) as never;
  }
  return out;
}

/** Runs or cancels a voice-proposed action after the person decides on screen. */
export async function decideVoiceAction(
  ctx: AssistantContext,
  id: string,
  approved: boolean,
  spoken?: { phrases: string[] },
) {
  const { data: row } = await ctx.supabase
    .from("ai_action_requests")
    .select("tool, args, source, used_at")
    .eq("tool_call_id", id)
    .maybeSingle();
  if (!row || row.source !== "voice" || !row.args) return { ok: false, message: "This approval could not be found." };
  const via = spoken ? "voice" : "tap";
  const phrase = spoken ? spoken.phrases.join(" | ").slice(0, 400) : null;
  if (!approved) {
    await ctx.supabase.from("ai_action_requests").update({ used_at: new Date().toISOString(), outcome: "cancelled", decided_via: via, voice_phrase: phrase }).eq("tool_call_id", id).is("used_at", null);
    return { ok: true, message: "Cancelled. Nothing was saved." };
  }
  if (spoken) {
    const check = checkVoiceApproval(row.tool, spoken.phrases);
    if (!check.ok) return { ok: false, message: check.message };
  }
  const t = buildBusinessTools(ctx)[row.tool] as { execute?: (a: unknown, o: unknown) => Promise<unknown> } | undefined;
  if (!t?.execute) return { ok: false, message: "This action is not available." };
  if (!row.used_at) await ctx.supabase.from("ai_action_requests").update({ decided_via: via, voice_phrase: phrase }).eq("tool_call_id", id).is("used_at", null);
  const result = (await t.execute(row.args, { toolCallId: id, messages: [] })) as Record<string, unknown>;
  return { ok: Boolean(result["created"] || result["changed"]), result };
}

/** Builds the cost line row. Material prices only ever come from a saved vendor rate. */
async function planCostLine(
  ctx: { supabase: AssistantContext["supabase"] },
  args: { line_type: string; description: string; quantity: number; unit_code: string; rate_id: string; basis: string; basis_source: string },
) {
  const { costLineRow } = await import("../estimating/bid-changes");
  let rate: Parameters<typeof costLineRow>[1] = null;
  if (args.rate_id) {
    if (!/^[0-9a-f-]{36}$/i.test(args.rate_id)) return { error: "That price-list rate id is not valid." };
    const { data } = await ctx.supabase.from("vendor_material_rates").select("id, material_id, vendor_id, unit_code, cost_per_unit, expiration_date, is_current").eq("id", args.rate_id).maybeSingle();
    if (!data) return { error: "That price-list rate was not found." };
    rate = data;
  }
  return costLineRow(args, rate, new Date().toISOString().slice(0, 10));
}
