import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Check, Plus } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import {
  labelize,
  OsCard,
  OsEmpty,
  OsFilterBar,
  OsMetric,
  OsPageHeader,
  OsPill,
  shortDate,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/tasks")({
  validateSearch: (search: Record<string, unknown>): { view?: string } => {
    const view = search["view"];
    return typeof view === "string" &&
      ["mine", "today", "upcoming", "overdue", "completed", "team"].includes(view)
      ? { view }
      : {};
  },
  head: () => ({ meta: [{ title: "Tasks — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: TasksPage,
});

const TASK_TYPES = [
  "CALL",
  "EMAIL",
  "MEETING",
  "SITE_VISIT",
  "ESTIMATE",
  "PROPOSAL",
  "MATERIAL",
  "PROJECT",
  "FINANCE",
  "OTHER",
] as const;

const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;

function useTasks() {
  return useQuery({
    queryKey: ["os-tasks"],
    queryFn: async () => {
      const [tasks, staff] = await Promise.all([
        supabase.from("tasks").select("*").order("due_at", { ascending: true, nullsFirst: false }),
        supabase.from("profiles").select("id, full_name").eq("is_active", true).order("full_name"),
      ]);
      return { tasks: tasks.data ?? [], staff: staff.data ?? [] };
    },
  });
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function TasksPage() {
  const qc = useQueryClient();
  const { data: session } = useOsSession();
  const { data, isLoading } = useTasks();
  const { view: requestedView } = Route.useSearch();
  const [view, setView] = useState(requestedView ?? "mine");
  useEffect(() => {
    setView(requestedView ?? "mine");
  }, [requestedView]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    task_type: "CALL",
    priority: "MEDIUM",
    due_at: "",
    assigned_to: "",
  });

  const tasks = data?.tasks ?? [];
  const staff = data?.staff ?? [];
  const nameOf = (id: string | null) => staff.find((s) => s.id === id)?.full_name ?? "Unassigned";

  const today = startOfToday();
  const tomorrow = new Date(today.getTime() + 86_400_000);
  const open = tasks.filter((t) => t.status === "OPEN" || t.status === "IN_PROGRESS");

  const buckets = {
    mine: open.filter((t) => t.assigned_to === session?.userId),
    today: open.filter(
      (t) => t.due_at && new Date(t.due_at) >= today && new Date(t.due_at) < tomorrow,
    ),
    upcoming: open.filter((t) => t.due_at && new Date(t.due_at) >= tomorrow),
    overdue: open.filter((t) => t.due_at && new Date(t.due_at) < today),
    completed: tasks.filter((t) => t.status === "COMPLETED"),
    team: open,
  } satisfies Record<string, typeof tasks>;

  const complete = useMutation({
    mutationFn: async ({ id, done }: { id: string; done: boolean }) => {
      const { error } = await supabase
        .from("tasks")
        .update({
          status: done ? "COMPLETED" : "OPEN",
          completed_at: done ? new Date().toISOString() : null,
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["os-tasks"] }),
  });

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("tasks").insert({
        title: form.title.trim(),
        description: form.description.trim() || null,
        task_type: form.task_type,
        priority: form.priority as "LOW" | "MEDIUM" | "HIGH" | "URGENT",
        due_at: form.due_at ? new Date(form.due_at).toISOString() : null,
        assigned_to: form.assigned_to || session?.userId || null,
        created_by: session?.userId ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["os-tasks"] });
      setShowForm(false);
      setForm({
        title: "",
        description: "",
        task_type: "CALL",
        priority: "MEDIUM",
        due_at: "",
        assigned_to: "",
      });
    },
  });

  const list = (buckets as Record<string, typeof tasks>)[view] ?? [];
  const input =
    "h-9 w-full rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-sm text-foreground outline-none focus:border-accent";

  return (
    <>
      <OsPageHeader
        eyebrow="Work"
        title="Tasks"
        subtitle="One task system attached to every record in DPG OS."
        actions={
          <button
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex h-9 items-center gap-2 rounded-sm bg-accent px-3 text-xs font-bold uppercase tracking-[0.14em] text-accent-foreground"
          >
            <Plus className="h-3.5 w-3.5" /> New task
          </button>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <OsMetric label="My open tasks" value={String(buckets.mine.length)} accent />
        <OsMetric label="Due today" value={String(buckets.today.length)} />
        <OsMetric label="Overdue" value={String(buckets.overdue.length)} />
        <OsMetric label="Team open" value={String(buckets.team.length)} />
      </div>

      {showForm ? (
        <OsCard className="mb-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              className={input}
              placeholder="Task title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
            <select
              className={input}
              value={form.task_type}
              onChange={(e) => setForm({ ...form, task_type: e.target.value })}
            >
              {TASK_TYPES.map((t) => (
                <option key={t} value={t}>
                  {labelize(t)}
                </option>
              ))}
            </select>
            <select
              className={input}
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {labelize(p)} priority
                </option>
              ))}
            </select>
            <input
              className={input}
              type="datetime-local"
              value={form.due_at}
              onChange={(e) => setForm({ ...form, due_at: e.target.value })}
            />
            <select
              className={input}
              value={form.assigned_to}
              onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}
            >
              <option value="">Assign to me</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name}
                </option>
              ))}
            </select>
            <input
              className={input}
              placeholder="Description (optional)"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <button
            disabled={!form.title.trim() || create.isPending}
            onClick={() => create.mutate()}
            className="mt-4 rounded-sm bg-accent px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-accent-foreground disabled:opacity-40"
          >
            Create task
          </button>
        </OsCard>
      ) : null}

      <OsFilterBar
        active={view}
        onChange={setView}
        options={[
          { id: "mine", label: "My tasks", count: buckets.mine.length },
          { id: "today", label: "Today", count: buckets.today.length },
          { id: "upcoming", label: "Upcoming", count: buckets.upcoming.length },
          { id: "overdue", label: "Overdue", count: buckets.overdue.length },
          { id: "completed", label: "Completed", count: buckets.completed.length },
          { id: "team", label: "Team tasks", count: buckets.team.length },
        ]}
      />

      <OsCard className="p-0">
        {isLoading ? (
          <OsEmpty message="Loading tasks…" />
        ) : list.length === 0 ? (
          <OsEmpty message="Nothing in this view." />
        ) : (
          <ul className="divide-y divide-[var(--os-border)]">
            {list.map((t) => {
              const overdue = t.status !== "COMPLETED" && t.due_at && new Date(t.due_at) < today;
              return (
                <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <button
                    aria-label="Toggle complete"
                    onClick={() => complete.mutate({ id: t.id, done: t.status !== "COMPLETED" })}
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border ${
                      t.status === "COMPLETED"
                        ? "border-accent bg-accent text-accent-foreground"
                        : "border-[var(--os-border)] text-transparent hover:border-accent"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm ${t.status === "COMPLETED" ? "text-muted-foreground line-through" : "text-foreground"}`}
                    >
                      {t.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {labelize(t.task_type)} · {nameOf(t.assigned_to)}
                      {t.related_label ? ` · ${t.related_label}` : ""}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground">{shortDate(t.due_at)}</span>
                  <OsPill
                    label={overdue ? "Overdue" : labelize(t.priority)}
                    tone={
                      overdue
                        ? "warn"
                        : t.priority === "HIGH" || t.priority === "URGENT"
                          ? "accent"
                          : "muted"
                    }
                  />
                </li>
              );
            })}
          </ul>
        )}
      </OsCard>
    </>
  );
}
