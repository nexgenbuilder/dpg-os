import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

import {
  clip,
  mergeEvents,
  sortEvents,
  type EventModule,
  type EventRef,
  type RoadmapMilestone,
  type RoadmapTask,
  type TimelineEvent,
} from "./contract";

/** Everything the timeline UI and Ask DPG need for one project or contact. */
export type EventBundle = {
  events: TimelineEvent[];
  tasks: RoadmapTask[];
  milestones: RoadmapMilestone[];
  people: { id: string; name: string }[];
};

type Res<T> = { data: T[] | null; error: { message: string } | null };

async function rows<T>(p: PromiseLike<Res<T>>): Promise<T[]> {
  const r = await p;
  if (r.error) throw new Error(r.error.message);
  return (r.data ?? []) as T[];
}

const skip = <T,>(): Res<T> => ({ data: [], error: null });

const LIM = 300;

type ProjectRow = { id: string; name: string; project_code: string; opportunity_id: string | null; contact_id: string | null };
type EstimateRow = { id: string; name: string; estimate_code: string; opportunity_id: string | null; contact_id: string | null; created_at: string; created_by: string | null };
type VersionRow = {
  id: string; estimate_id: string; version_number: number; status: string; selling_price: number;
  created_at: string; created_by: string | null;
  approved_at: string | null; approved_by: string | null; sent_at: string | null; accepted_at: string | null;
};

/** Labels a raw action type like "change_draft_scope" as "Change draft scope". */
function labelize(value: string | null | undefined): string {
  if (!value) return "—";
  return value.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function money(n: number | null | undefined): string {
  if (n === null || n === undefined) return "";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

/**
 * Builds the unified project event stream from the records that already exist.
 * Read-only over every source table; RLS on those tables is what decides what
 * the caller may see — this adapter never widens access.
 */
export async function loadProjectEvents(
  db: SupabaseClient<Database>,
  opts: { projectId?: string | null; contactId?: string | null },
): Promise<EventBundle> {
  let contactId = opts.contactId ?? null;
  const oppIds: string[] = [];
  let project: ProjectRow | null = null;

  if (opts.projectId) {
    const { data: p, error } = await db
      .from("projects")
      .select("id, name, project_code, opportunity_id, contact_id")
      .eq("id", opts.projectId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!p) return { events: [], tasks: [], milestones: [], people: [] };
    project = p as ProjectRow;
    contactId = contactId ?? p.contact_id;
    if (p.opportunity_id) oppIds.push(p.opportunity_id);
  }

  if (contactId) {
    const oppRows = await rows<{ id: string }>(
      db.from("opportunities").select("id").eq("contact_id", contactId).limit(50),
    );
    for (const o of oppRows) if (!oppIds.includes(o.id)) oppIds.push(o.id);
  }

  const estimateFilters: string[] = [];
  if (oppIds.length) estimateFilters.push(`opportunity_id.in.(${oppIds.join(",")})`);
  if (contactId) estimateFilters.push(`contact_id.eq.${contactId}`);
  const estimates = estimateFilters.length
    ? await rows<EstimateRow>(
        db.from("estimates").select("id, name, estimate_code, opportunity_id, contact_id, created_at, created_by").or(estimateFilters.join(",")).limit(100),
      )
    : [];
  const estimateIds = estimates.map((e) => e.id);
  const versions = estimateIds.length
    ? await rows<VersionRow>(
        db.from("estimate_versions")
          .select("id, estimate_id, version_number, status, selling_price, created_at, created_by, approved_at, approved_by, sent_at, accepted_at")
          .in("estimate_id", estimateIds)
          .order("created_at", { ascending: false })
          .limit(200),
      )
    : [];
  const versionIds = versions.map((v) => v.id);
  const estimateById = new Map(estimateIds.map((id) => [id, estimates.find((e) => e.id === id) ?? null]));
  const versionById = new Map(versionIds.map((id) => [id, versions.find((v) => v.id === id) ?? null]));

  const relatedIds = [project?.id, ...oppIds, contactId].filter((x): x is string => Boolean(x));
  const projectId = project?.id ?? null;

  const payloadFilter = [
    ...estimateIds.slice(0, 20).map((id) => `payload->>estimate_id.eq.${id}`),
    ...(projectId ? [`payload->>project_id.eq.${projectId}`] : []),
  ].join(",");

  const [
    comms,
    acts,
    taskRows,
    coEvents,
    reconciliations,
    milestoneRows,
    mediaLinks,
    questions,
    proposalDocs,
    bidDocRows,
    sessionRows,
    aiActionRows,
    auditRows,
    oppRows,
    staff,
  ] = await Promise.all([
    relatedIds.length
      ? db
          .from("communications")
          .select("id, occurred_at, comm_type, subject, body, actor_id, contact_id, related_id, related_type, related_label")
          .or(`related_id.in.(${relatedIds.join(",")})${contactId ? `,contact_id.eq.${contactId}` : ""}`)
          .order("occurred_at", { ascending: false })
          .limit(LIM)
      : Promise.resolve(skip<Record<string, never>>()),
    relatedIds.length
      ? db
          .from("activities")
          .select("id, created_at, activity_type, title, body, actor_id, related_id, related_type")
          .in("related_id", relatedIds)
          .order("created_at", { ascending: false })
          .limit(LIM)
      : Promise.resolve(skip<Record<string, never>>()),
    relatedIds.length
      ? db
          .from("tasks")
          .select("id, title, status, due_at, completed_at, assigned_to, created_at, created_by, related_id, related_type")
          .in("related_id", relatedIds)
          .limit(LIM)
      : Promise.resolve(skip<Record<string, never>>()),
    projectId
      ? db
          .from("change_order_events")
          .select("id, action, created_at, actor_id, change_order_id, record")
          .eq("project_id", projectId)
          .order("created_at", { ascending: false })
          .limit(200)
      : Promise.resolve(skip<Record<string, never>>()),
    projectId
      ? db
          .from("project_material_reconciliations")
          .select("id, created_at, created_by, notes")
          .eq("project_id", projectId)
          .order("created_at", { ascending: false })
          .limit(50)
      : Promise.resolve(skip<Record<string, never>>()),
    projectId
      ? db
          .from("project_milestones")
          .select("id, name, due_date, completed_at, sort_order")
          .eq("project_id", projectId)
          .order("sort_order")
      : Promise.resolve(skip<Record<string, never>>()),
    projectId
      ? db
          .from("media_project_links")
          .select("id, created_at, linked_by, album, media_id, media(filename, media_kind, category, visibility)")
          .eq("project_id", projectId)
          .order("created_at", { ascending: false })
          .limit(200)
      : Promise.resolve(skip<Record<string, never>>()),
    versionIds.length
      ? db
          .from("estimate_open_questions")
          .select("id, version_id, question, answer, status, blocks_pricing, source, created_at, created_by, answered_at, answered_by")
          .in("version_id", versionIds)
          .limit(200)
      : Promise.resolve(skip<Record<string, never>>()),
    estimateIds.length
      ? db
          .from("proposal_documents")
          .select("id, estimate_id, version_id, template, status, created_at, created_by")
          .in("estimate_id", estimateIds)
          .order("created_at", { ascending: false })
          .limit(50)
      : Promise.resolve(skip<Record<string, never>>()),
    estimateIds.length
      ? db
          .from("bid_documents")
          .select("id, estimate_id, title, kind, created_at, created_by")
          .eq("archived", false)
          .in("estimate_id", estimateIds)
          .limit(100)
      : Promise.resolve(skip<Record<string, never>>()),
    projectId
      ? db
          .from("bid_sessions")
          .select("id, project_id, estimate_version_id, status, created_at, created_by")
          .eq("project_id", projectId)
          .order("created_at", { ascending: false })
          .limit(50)
      : Promise.resolve(skip<Record<string, never>>()),
    payloadFilter
      ? db
          .from("ai_actions")
          .select("id, action_type, prompt, status, created_at, requested_by, payload")
          .or(payloadFilter)
          .order("created_at", { ascending: false })
          .limit(100)
      : Promise.resolve(skip<Record<string, never>>()),
    db
      .from("audit_events")
      .select("id, action, actor_id, actor_name, created_at, record_id, record_type, record_label, previous_value, new_value")
      .in("record_type", ["estimate", "estimate_version", "project", "change_order"])
      .order("created_at", { ascending: false })
      .limit(200),
    oppIds.length
      ? db
          .from("opportunities")
          .select("id, name, opportunity_code, stage, created_at, assigned_to")
          .in("id", oppIds)
          .limit(50)
      : Promise.resolve(skip<Record<string, never>>()),
    db.from("profiles").select("id, full_name"),
  ]);

  const name = new Map(
    ((await staff).data ?? []).map((s: { id: string; full_name: string | null }) => [s.id, s.full_name ?? null]),
  );
  const who = (id: string | null | undefined): string | null => (id ? (name.get(id) ?? null) : null);

  const auditIdSet = new Set<string>([projectId ?? "", ...estimateIds, ...versionIds].filter(Boolean));
  for (const e of (await coEvents).data ?? []) auditIdSet.add(String((e as { change_order_id?: string }).change_order_id ?? ""));

  type Draft = { at: string; module: EventModule; type: string; title: string; summary: string | null; actorId: string | null; ref: EventRef | null; key: string };
  const drafts: Draft[] = [];
  const push = (d: Draft) => {
    if (!d.at) return;
    drafts.push(d);
  };

  // Communications, activities, tasks
  for (const c of (await comms).data ?? []) {
    const r = c as { id: string; occurred_at: string; comm_type: string; subject: string | null; body: string | null; actor_id: string | null; related_id: string | null; related_type: string | null; related_label: string | null };
    push({
      key: `communication:${r.id}:logged`, at: r.occurred_at, module: "communication", type: "communication.logged",
      title: r.subject ?? labelize(r.comm_type),
      summary: clip(r.body),
      actorId: r.actor_id,
      ref: r.related_id ? { type: r.related_type ?? "communication", id: r.related_id, label: r.related_label ?? null } : { type: "communication", id: r.id },
    });
  }
  for (const a of (await acts).data ?? []) {
    const r = a as { id: string; created_at: string; activity_type: string; title: string; body: string | null; actor_id: string | null; related_id: string | null };
    push({
      key: `activity:${r.id}`, at: r.created_at, module: "activity", type: "activity.logged",
      title: r.title, summary: clip(r.body), actorId: r.actor_id,
      ref: r.related_id ? { type: "project", id: r.related_id } : null,
    });
  }
  const tasks: RoadmapTask[] = [];
  for (const t of (await taskRows).data ?? []) {
    const r = t as { id: string; title: string; status: string; due_at: string | null; completed_at: string | null; assigned_to: string | null; created_at: string; created_by: string | null };
    tasks.push({ id: r.id, title: r.title, status: r.status, due_at: r.due_at, assigned_to: r.assigned_to });
    push({
      key: `task:${r.id}:created`, at: r.created_at, module: "task", type: "task.created",
      title: `Task added — ${r.title}`, summary: r.status ? labelize(r.status) : null, actorId: r.created_by,
      ref: { type: "task", id: r.id, label: r.title },
    });
    if (r.completed_at) {
      push({
        key: `task:${r.id}:completed`, at: r.completed_at, module: "task", type: "task.completed",
        title: `Task completed — ${r.title}`, summary: null, actorId: r.assigned_to,
        ref: { type: "task", id: r.id, label: r.title },
      });
    }
  }

  // Opportunities (contact timelines)
  for (const o of (await oppRows).data ?? []) {
    const r = o as { id: string; name: string; opportunity_code: string; created_at: string; assigned_to: string | null };
    push({
      key: `opportunity:${r.id}:created`, at: r.created_at, module: "opportunity", type: "opportunity.created",
      title: `Opportunity created — ${r.name} (${r.opportunity_code})`, summary: null, actorId: r.assigned_to,
      ref: { type: "opportunity", id: r.id, label: r.opportunity_code },
    });
  }

  // Estimates and versions
  for (const e of estimates) {
    push({
      key: `estimate:${e.id}:created`, at: e.created_at, module: "estimate", type: "estimate.created",
      title: `Bid started — ${e.name} (${e.estimate_code})`, summary: null, actorId: e.created_by,
      ref: { type: "estimate", id: e.id, label: e.estimate_code },
    });
  }
  for (const v of versions) {
    const est = estimateById.get(v.estimate_id) ?? null;
    const ref: EventRef = est ? { type: "estimate", id: est.id, label: `${est.estimate_code} v${v.version_number}` } : { type: "estimate_version", id: v.id, label: `v${v.version_number}` };
    push({
      key: `estimate_version:${v.id}:created`, at: v.created_at, module: "estimate", type: "estimate.version_created",
      title: `Draft v${v.version_number} created`, summary: v.selling_price ? `Selling price ${money(v.selling_price)}` : null, actorId: v.created_by, ref,
    });
    if (v.approved_at) {
      push({
        key: `estimate_version:${v.id}:approved`, at: v.approved_at, module: "estimate", type: "estimate.version_approved",
        title: `v${v.version_number} approved for proposal`, summary: `Selling price ${money(v.selling_price)}`, actorId: v.approved_by, ref,
      });
    }
    if (v.sent_at) {
      push({ key: `estimate_version:${v.id}:sent`, at: v.sent_at, module: "proposal", type: "proposal.sent", title: `Proposal sent (v${v.version_number})`, summary: `Selling price ${money(v.selling_price)}`, actorId: null, ref });
    }
    if (v.accepted_at) {
      push({ key: `estimate_version:${v.id}:accepted`, at: v.accepted_at, module: "proposal", type: "proposal.accepted", title: `Proposal accepted (v${v.version_number})`, summary: `Accepted at ${money(v.selling_price)}`, actorId: null, ref });
    }
  }

  // Questions, proposal documents, project documents, sessions
  for (const q of (await questions).data ?? []) {
    const r = q as { id: string; version_id: string; question: string; answer: string | null; blocks_pricing: boolean; created_at: string; created_by: string | null; answered_at: string | null; answered_by: string | null };
    const v = versionById.get(r.version_id);
    const ref: EventRef = v && estimateById.get(v.estimate_id) ? { type: "estimate", id: v.estimate_id, label: "Open question" } : { type: "estimate_version", id: r.version_id };
    push({
      key: `open_question:${r.id}:raised`, at: r.created_at, module: "estimate", type: "question.raised",
      title: `Open question — ${clip(r.question, 90)}`, summary: r.blocks_pricing ? "Blocks pricing" : null, actorId: r.created_by, ref,
    });
    if (r.answered_at && r.answer) {
      push({ key: `open_question:${r.id}:answered`, at: r.answered_at, module: "estimate", type: "question.answered", title: `Answered — ${clip(r.question, 90)}`, summary: clip(r.answer, 120), actorId: r.answered_by, ref });
    }
  }
  for (const d of (await proposalDocs).data ?? []) {
    const r = d as { id: string; estimate_id: string; template: string; status: string; created_at: string; created_by: string };
    push({
      key: `proposal_document:${r.id}`, at: r.created_at, module: "proposal", type: "proposal.generated",
      title: `Proposal PDF generated (${labelize(r.template)})`, summary: labelize(r.status), actorId: r.created_by,
      ref: { type: "estimate", id: r.estimate_id, label: "Proposal" },
    });
  }
  for (const d of (await bidDocRows).data ?? []) {
    const r = d as { id: string; estimate_id: string; title: string; kind: string; created_at: string; created_by: string | null };
    push({
      key: `bid_document:${r.id}`, at: r.created_at, module: "estimate", type: "document.added",
      title: `Project document added — ${r.title}`, summary: labelize(r.kind), actorId: r.created_by,
      ref: { type: "estimate", id: r.estimate_id, label: r.title },
    });
  }
  for (const s of (await sessionRows).data ?? []) {
    const r = s as { id: string; estimate_version_id: string; status: string; created_at: string; created_by: string };
    const v = versionById.get(r.estimate_version_id);
    const ref: EventRef = v && estimateById.get(v.estimate_id) ? { type: "estimate", id: v.estimate_id, label: "Bid session" } : { type: "project", id: projectId ?? r.id };
    push({
      key: `bid_session:${r.id}:started`, at: r.created_at, module: "estimate", type: "bid_session.started",
      title: "Bid session started", summary: labelize(r.status), actorId: r.created_by, ref,
    });
  }

  // Project execution: change orders, materials, milestones, media
  for (const e of (await coEvents).data ?? []) {
    const r = e as { id: string; action: string; created_at: string; actor_id: string | null; change_order_id: string; record: unknown };
    const rec = (r.record ?? {}) as { code?: string; description?: string | null; amount?: number | null };
    push({
      key: `change_order_event:${r.id}`, at: r.created_at, module: "change_order", type: `change_order.${r.action}`,
      title: `Change order ${rec.code ?? ""} — ${labelize(r.action)}`.replace("—  ", "— "),
      summary: [rec.description ? clip(rec.description, 120) : null, rec.amount != null ? money(rec.amount) : null].filter(Boolean).join(" · ") || null,
      actorId: r.actor_id,
      ref: projectId ? { type: "project_changes", id: projectId, label: rec.code ?? "Change order" } : null,
    });
  }
  for (const m of (await reconciliations).data ?? []) {
    const r = m as { id: string; created_at: string; created_by: string | null; notes: string | null };
    push({
      key: `material_reconciliation:${r.id}`, at: r.created_at, module: "materials", type: "materials.reconciled",
      title: "Materials reconciled to the accepted budget", summary: clip(r.notes, 140), actorId: r.created_by,
      ref: projectId ? { type: "project_materials", id: projectId } : null,
    });
  }
  const milestones: RoadmapMilestone[] = [];
  for (const m of (await milestoneRows).data ?? []) {
    const r = m as { id: string; name: string; due_date: string | null; completed_at: string | null };
    milestones.push({ id: r.id, name: r.name, due_date: r.due_date, completed_at: r.completed_at });
    if (r.completed_at) {
      push({
        key: `milestone:${r.id}:completed`, at: r.completed_at, module: "milestone", type: "milestone.completed",
        title: `Milestone completed — ${r.name}`, summary: null, actorId: null,
        ref: projectId ? { type: "project", id: projectId, label: r.name } : null,
      });
    }
  }
  for (const l of (await mediaLinks).data ?? []) {
    const r = l as { id: string; created_at: string; linked_by: string | null; album: string; media_id: string; media: { filename: string; media_kind: string; category: string } | null };
    const kind = r.media?.media_kind === "video" ? "Video" : "Photo";
    push({
      key: `media_project_link:${r.id}`, at: r.created_at, module: "media", type: "media.linked",
      title: `${kind} added${r.album ? ` — ${labelize(r.album)}` : ""}`, summary: r.media?.filename ?? null, actorId: r.linked_by,
      ref: { type: "media", id: r.media_id, label: r.media?.filename ?? "Media" },
    });
  }

  // Ask DPG actions and audit
  for (const a of (await aiActionRows).data ?? []) {
    const r = a as { id: string; action_type: string; prompt: string; status: string; created_at: string; requested_by: string | null; payload: unknown };
    const payload = (r.payload ?? {}) as { estimate_id?: string; project_id?: string };
    const ref: EventRef | null = payload.estimate_id
      ? { type: "estimate", id: payload.estimate_id, label: "Ask DPG change" }
      : payload.project_id
        ? { type: "project", id: payload.project_id }
        : projectId
          ? { type: "project", id: projectId }
          : null;
    push({
      key: `ai_action:${r.id}`, at: r.created_at, module: "ai", type: `ai.${r.action_type}`,
      title: `Ask DPG — ${labelize(r.action_type)}`, summary: [clip(r.prompt, 120), labelize(r.status)].filter(Boolean).join(" · "), actorId: r.requested_by, ref,
    });
  }
  for (const a of (await auditRows).data ?? []) {
    const r = a as { id: string; action: string; actor_id: string | null; actor_name: string | null; created_at: string; record_id: string | null; record_type: string; record_label: string | null; previous_value: string | null; new_value: string | null };
    if (!r.record_id || !auditIdSet.has(r.record_id)) continue;
    push({
      key: `audit_event:${r.id}`, at: r.created_at, module: "team", type: "audit.changed",
      title: `${r.record_label ?? labelize(r.record_type)} — ${labelize(r.action)}`,
      summary: r.previous_value || r.new_value ? `${r.previous_value ?? "—"} → ${r.new_value ?? "—"}` : null,
      actorId: r.actor_id,
      ref: r.record_type === "estimate" || r.record_type === "estimate_version"
        ? { type: "estimate", id: r.record_id, label: r.record_label ?? null }
        : r.record_type === "project"
          ? { type: "project", id: r.record_id }
          : null,
    });
  }

  // Team decisions: flagged messages in this record's team threads (read-only; RLS on team tables applies).
  const threadRecordIds = [projectId, ...oppIds, ...estimateIds].filter((x): x is string => Boolean(x));
  if (threadRecordIds.length) {
    const { data: threads } = await db
      .from("team_threads")
      .select("id, related_label")
      .eq("kind", "RECORD")
      .in("related_id", threadRecordIds);
    const threadIds = (threads ?? []).map((t) => t.id);
    if (threadIds.length) {
      const { data: decisions } = await db
        .from("team_messages")
        .select("id, thread_id, body, author_id, decided_by, created_at")
        .in("thread_id", threadIds)
        .eq("is_decision", true)
        .is("deleted_at", null)
        .limit(100);
      for (const m of decisions ?? []) {
        push({
          key: `team_message:${m.id}`, at: m.created_at, module: "team", type: "team.decision",
          title: `Team decision — ${clip(m.body, 90)}`,
          summary: "Team decision, not a customer approval",
          actorId: m.decided_by ?? m.author_id,
          ref: { type: "team_thread", id: m.thread_id, label: "Team chat" },
        });
      }
    }
  }

  const events = sortEvents(
    mergeEvents(
      drafts.map((d) => ({
        id: d.key,
        at: d.at,
        module: d.module,
        type: d.type,
        title: d.title,
        summary: d.summary,
        actorId: d.actorId,
        actorName: who(d.actorId),
        ref: d.ref,
      })),
    ),
  ).slice(0, 400);

  const people = [...name.entries()]
    .map(([id, n]) => ({ id, name: n ?? "Team member" }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return { events, tasks, milestones, people };
}
