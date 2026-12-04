import {tool} from "ai";
import {z} from "zod";
import type {AssistantContext} from "./context.server";
import {claimApproval, TOOL_LABELS} from "../agent-core/operations.server";
const DAY=86_400_000;
const OPEN_TASK="OPEN";
const UUID=/^[0-9a-f-]{36}$/i;
const isPast=(s:string|null)=>s!==null && Date.parse(s)<Date.now();
const short = (value: unknown, max = 180) => {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  return text.length > max ? `${text.slice(0, max)}…` : text;
};

// Portal-only tools use the signed-in employee session. External discovery uses the reviewed registry.
export function portalTools(ctx:AssistantContext){
  return {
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
        const denied = await claimApproval(ctx, toolCallId, "send_team_message", args);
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
        for (const t of (tasks.data ?? [])) {
          const k = String(t.assigned_to ?? "");
          const b = load.get(k) ?? { open: 0, overdue: 0 };
          b.open += 1;
          if (isPast(t.due_at)) b.overdue += 1;
          load.set(k, b);
        }
        const { suggestOwners } = await import("@/lib/team/handoff");
        const people = (profiles.data ?? []).map((p) => ({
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
