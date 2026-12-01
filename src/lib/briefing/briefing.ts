/**
 * Personal daily briefing (Sprint I). Read-only: built from records the person can already
 * see (RLS applies to every query) and never written anywhere. Shared by the Home card and
 * Ask DPG's `my_briefing` tool so both say the same thing.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export type BriefingItem = { label: string; detail: string | null; href: string | null; tone: "urgent" | "normal" };
export type BriefingSection = { key: string; title: string; items: BriefingItem[] };
export type Briefing = {
  since: string;
  sinceCounts: { notifications: number; teamMessages: number; tasksAssigned: number; leads: number; decisions: number };
  sections: BriefingSection[];
};

export type BriefingInput = {
  now: number;
  since: number;
  userId: string;
  roles: string[];
  tasks: { id: string; title: string; due_at: string | null; created_at: string; assigned_to: string | null; related_label: string | null }[];
  notifications: { title: string; body: string | null; created_at: string; is_read: boolean; link_path: string | null; event_type: string }[];
  threads: { id: string | null; title: string | null; unread: number | null; notify: string | null; last_message_at: string | null }[];
  decisions: { body: string; created_at: string; thread_id: string }[];
  leads: { id: string; first_name: string; last_name: string; created_at: string; assigned_to: string | null; next_action: string | null; next_action_at: string | null }[];
  invoices: { id: string; invoice_number: string; status: string; due_date: string | null; total: number | null }[];
  projects: { id: string; name: string; status: string; project_manager_id: string | null; current_phase: string | null }[];
  opportunities: { id: string; name: string; stage: string }[];
};

const DAY = 86_400_000;
const has = (roles: string[], ...r: string[]) =>
  roles.includes("owner_admin") || roles.includes("admin") || r.some((x) => roles.includes(x));

/** Default "since your last visit" window when no visit is known: the last 24 hours. */
export function resolveSince(lastVisit: string | null, now: number): number {
  const t = lastVisit ? Date.parse(lastVisit) : NaN;
  if (!Number.isFinite(t) || t > now) return now - DAY;
  return Math.max(t, now - 30 * DAY);
}

export function buildBriefing(i: BriefingInput): Briefing {
  const after = (iso: string | null) => !!iso && Date.parse(iso) > i.since;
  const startOfTomorrow = new Date(i.now);
  startOfTomorrow.setHours(24, 0, 0, 0);
  const mine = i.tasks.filter((t) => t.assigned_to === i.userId);
  const overdue = mine.filter((t) => t.due_at && Date.parse(t.due_at) < i.now);
  const today = mine.filter((t) => t.due_at && Date.parse(t.due_at) >= i.now && Date.parse(t.due_at) < startOfTomorrow.getTime());

  const sections: BriefingSection[] = [];
  const taskItems: BriefingItem[] = [
    ...overdue.map((t) => ({ label: t.title, detail: `Overdue${t.related_label ? ` · ${t.related_label}` : ""}`, href: "/os/tasks", tone: "urgent" as const })),
    ...today.map((t) => ({ label: t.title, detail: `Due today${t.related_label ? ` · ${t.related_label}` : ""}`, href: "/os/tasks", tone: "normal" as const })),
  ];
  if (taskItems.length) sections.push({ key: "tasks", title: "Your tasks", items: taskItems.slice(0, 8) });

  const unreadThreads = i.threads.filter((t) => t.notify !== "muted" && (t.unread ?? 0) > 0);
  const unreadNotes = i.notifications.filter((n) => !n.is_read);
  const inbox: BriefingItem[] = [
    ...unreadNotes.slice(0, 5).map((n) => ({ label: n.title, detail: n.body, href: n.link_path, tone: n.event_type.includes("mention") ? ("urgent" as const) : ("normal" as const) })),
    ...unreadThreads.slice(0, 5).map((t) => ({ label: t.title ?? "Conversation", detail: `${t.unread} unread`, href: t.id ? `/os/messages?thread=${t.id}` : "/os/messages", tone: "normal" as const })),
  ];
  if (inbox.length) sections.push({ key: "inbox", title: "Waiting on you", items: inbox });

  if (has(i.roles, "sales_rep", "business_development")) {
    const myLeads = i.leads.filter((l) => l.assigned_to === i.userId || i.roles.includes("owner_admin"));
    const items = myLeads
      .filter((l) => l.next_action_at && Date.parse(l.next_action_at) < startOfTomorrow.getTime())
      .map((l) => ({ label: `${l.first_name} ${l.last_name}`, detail: l.next_action ?? "Follow up", href: `/os/leads/${l.id}`, tone: Date.parse(l.next_action_at!) < i.now ? ("urgent" as const) : ("normal" as const) }));
    if (items.length) sections.push({ key: "sales", title: "Lead follow-ups", items: items.slice(0, 6) });
  }
  if (has(i.roles, "estimator")) {
    const items = i.opportunities.filter((o) => o.stage === "ESTIMATE").map((o) => ({ label: o.name, detail: "Needs an estimate", href: `/os/opportunities/${o.id}`, tone: "normal" as const }));
    if (items.length) sections.push({ key: "estimating", title: "Bids to develop", items: items.slice(0, 6) });
  }
  if (has(i.roles, "project_manager", "field")) {
    const items = i.projects
      .filter((p) => p.status === "ACTIVE" && (i.roles.includes("owner_admin") || p.project_manager_id === i.userId || i.roles.includes("field")))
      .map((p) => ({ label: p.name, detail: p.current_phase, href: `/os/projects/${p.id}`, tone: "normal" as const }));
    if (items.length) sections.push({ key: "projects", title: "Active projects", items: items.slice(0, 6) });
  }
  if (has(i.roles, "accounting")) {
    const items = i.invoices
      .filter((v) => !["PAID", "VOID", "DRAFT"].includes(v.status) && v.due_date && Date.parse(v.due_date) < i.now)
      .map((v) => ({ label: `Invoice ${v.invoice_number}`, detail: "Past due", href: "/os/financials", tone: "urgent" as const }));
    if (items.length) sections.push({ key: "money", title: "Past-due invoices", items: items.slice(0, 6) });
  }

  return {
    since: new Date(i.since).toISOString(),
    sinceCounts: {
      notifications: i.notifications.filter((n) => after(n.created_at)).length,
      teamMessages: unreadThreads.filter((t) => after(t.last_message_at)).reduce((n, t) => n + (t.unread ?? 0), 0),
      tasksAssigned: mine.filter((t) => after(t.created_at)).length,
      leads: i.leads.filter((l) => after(l.created_at) && (l.assigned_to === i.userId || i.roles.includes("owner_admin"))).length,
      decisions: i.decisions.filter((d) => after(d.created_at)).length,
    },
    sections,
  };
}

/** Loads the inputs with the caller's own client, so row permissions decide what's included. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function loadBriefing(sb: SupabaseClient<any>, opts: { userId: string; roles: string[]; since: number; now?: number }): Promise<Briefing> {
  const now = opts.now ?? Date.now();
  const sinceIso = new Date(opts.since).toISOString();
  const [tasks, notifications, threads, decisions, leads, invoices, projects, opps] = await Promise.all([
    sb.from("tasks").select("id, title, due_at, created_at, assigned_to, related_label").eq("assigned_to", opts.userId).in("status", ["OPEN", "IN_PROGRESS"]).limit(200),
    sb.from("notifications").select("title, body, created_at, is_read, link_path, event_type").eq("user_id", opts.userId).order("created_at", { ascending: false }).limit(50),
    sb.from("my_team_threads").select("id, title, unread, notify, last_message_at"),
    sb.from("team_messages").select("body, created_at, thread_id").eq("is_decision", true).is("deleted_at", null).gt("created_at", sinceIso).limit(50),
    sb.from("leads").select("id, first_name, last_name, created_at, assigned_to, next_action, next_action_at").eq("archived", false).limit(300),
    sb.from("invoices").select("id, invoice_number, status, due_date, total").limit(300),
    sb.from("projects").select("id, name, status, project_manager_id, current_phase").limit(200),
    sb.from("opportunities").select("id, name, stage").eq("stage", "ESTIMATE").limit(100),
  ]);
  return buildBriefing({
    now,
    since: opts.since,
    userId: opts.userId,
    roles: opts.roles,
    tasks: (tasks.data ?? []) as BriefingInput["tasks"],
    notifications: (notifications.data ?? []) as BriefingInput["notifications"],
    threads: (threads.data ?? []) as BriefingInput["threads"],
    decisions: (decisions.data ?? []) as BriefingInput["decisions"],
    leads: (leads.data ?? []) as BriefingInput["leads"],
    invoices: (invoices.data ?? []) as BriefingInput["invoices"],
    projects: (projects.data ?? []) as BriefingInput["projects"],
    opportunities: (opps.data ?? []) as BriefingInput["opportunities"],
  });
}
