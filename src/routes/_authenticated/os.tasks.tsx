import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Check, Plus } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useCanWrite } from "@/lib/os-permissions";
import { OsActionButton, OsActions, OsConfirmAction } from "@/components/os/os-actions";
import { OsButton, OsDialog, OsInput, OsSelect } from "@/components/os/os-form";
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
  staticData: { sitemap: false },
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
      if (tasks.error) throw tasks.error;
      if (staff.error) throw staff.error;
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
  const { data, isLoading, error } = useTasks();
  const { data: canWrite = false } = useCanWrite("work");
  const [editId, setEditId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(null);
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
      if (!canWrite) throw new Error("You do not have permission to update tasks.");
      const { error } = await supabase
        .from("tasks")
        .update({
          status: done ? "COMPLETED" : "OPEN",
          completed_at: done ? new Date().toISOString() : null,
        })
        .eq("id", id)
        .select("id")
        .single();
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["os-tasks"] });
      qc.invalidateQueries({ queryKey: ["os-command-center"] });
      qc.invalidateQueries({ queryKey: ["os-my-work"] });
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      if (!canWrite || !form.title.trim())
        throw new Error("Enter a title and ensure you have permission to save tasks.");
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        task_type: form.task_type,
        priority: form.priority as "LOW" | "MEDIUM" | "HIGH" | "URGENT",
        due_at: form.due_at ? new Date(form.due_at).toISOString() : null,
        assigned_to: form.assigned_to || (editId ? null : session?.userId) || null,
      };
      const { error } = editId
        ? await supabase.from("tasks").update(payload).eq("id", editId).select("id").single()
        : await supabase.from("tasks").insert({ ...payload, created_by: session?.userId ?? null });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["os-tasks"] });
      setShowForm(false);
      setEditId(null);
      qc.invalidateQueries({ queryKey: ["os-command-center"] });
      qc.invalidateQueries({ queryKey: ["os-my-work"] });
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

  const remove = useMutation({
    mutationFn: async () => {
      if (!canWrite || !pendingDelete) throw new Error("You cannot delete this task.");
      const result = await supabase
        .from("tasks")
        .delete()
        .eq("id", pendingDelete.id)
        .select("id")
        .single();
      if (result.error) throw result.error;
    },
    onSuccess: () => {
      setPendingDelete(null);
      qc.invalidateQueries({ queryKey: ["os-tasks"] });
      qc.invalidateQueries({ queryKey: ["os-command-center"] });
      qc.invalidateQueries({ queryKey: ["os-my-work"] });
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
          <OsActionButton
            action="add"
            variant="primary"
            disabled={!canWrite}
            onClick={() => {
              create.reset();
              setEditId(null);
              setForm({
                title: "",
                description: "",
                task_type: "CALL",
                priority: "MEDIUM",
                due_at: "",
                assigned_to: "",
              });
              setShowForm(true);
            }}
          >
            New task
          </OsActionButton>
        }
      />

      {error || complete.error ? (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {error?.message ?? complete.error?.message}
        </p>
      ) : null}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <OsMetric label="My open tasks" value={String(buckets.mine.length)} accent />
        <OsMetric label="Due today" value={String(buckets.today.length)} />
        <OsMetric label="Overdue" value={String(buckets.overdue.length)} />
        <OsMetric label="Team open" value={String(buckets.team.length)} />
      </div>

      {showForm ? (
        <OsDialog
          title={editId ? "Edit task" : "New task"}
          onClose={() => {
            if (!create.isPending) setShowForm(false);
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <OsInput
              label="Task title"
              required
              placeholder="Task title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
            <OsSelect
              label="Task type"
              value={form.task_type}
              onChange={(e) => setForm({ ...form, task_type: e.target.value })}
            >
              {TASK_TYPES.map((t) => (
                <option key={t} value={t}>
                  {labelize(t)}
                </option>
              ))}
            </OsSelect>
            <OsSelect
              label="Priority"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {labelize(p)} priority
                </option>
              ))}
            </OsSelect>
            <OsInput
              label="Due date and time"
              type="datetime-local"
              value={form.due_at}
              onChange={(e) => setForm({ ...form, due_at: e.target.value })}
            />
            <OsSelect
              label="Assigned to"
              value={form.assigned_to}
              onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}
            >
              <option value="">{editId ? "Unassigned" : "Assign to me"}</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name}
                </option>
              ))}
            </OsSelect>
            <OsInput
              label="Description (optional)"
              placeholder="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          {create.error ? (
            <p role="alert" className="mt-4 text-sm text-destructive">
              {create.error.message}
            </p>
          ) : null}
          <div className="mt-5 flex justify-end gap-2">
            <OsButton
              variant="ghost"
              disabled={create.isPending}
              onClick={() => setShowForm(false)}
            >
              Cancel
            </OsButton>
            <OsButton
              disabled={!form.title.trim() || create.isPending}
              onClick={() => create.mutate()}
            >
              {create.isPending ? "Saving…" : editId ? "Save task" : "Create task"}
            </OsButton>
          </div>
        </OsDialog>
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
                  <OsActions label={`Actions for ${t.title}`}>
                    <OsActionButton
                      action={t.status === "COMPLETED" ? "restore" : "save"}
                      disabled={!canWrite || complete.isPending}
                      onClick={() => complete.mutate({ id: t.id, done: t.status !== "COMPLETED" })}
                    >
                      {t.status === "COMPLETED" ? "Reopen" : "Complete"}
                    </OsActionButton>
                    <OsActionButton
                      action="edit"
                      disabled={!canWrite}
                      onClick={() => {
                        create.reset();
                        setEditId(t.id);
                        const date = t.due_at ? new Date(t.due_at) : null;
                        const localDate = date
                          ? new Date(date.getTime() - date.getTimezoneOffset() * 60000)
                              .toISOString()
                              .slice(0, 16)
                          : "";
                        setForm({
                          title: t.title,
                          description: t.description ?? "",
                          task_type: t.task_type,
                          priority: t.priority,
                          assigned_to: t.assigned_to ?? "",
                          due_at: localDate,
                        });
                        setShowForm(true);
                      }}
                    />
                    <OsActionButton
                      action="delete"
                      disabled={!canWrite}
                      onClick={() => {
                        remove.reset();
                        setPendingDelete({ id: t.id, title: t.title });
                      }}
                    />
                  </OsActions>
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
      {pendingDelete ? (
        <OsConfirmAction
          title="Delete task?"
          description={`“${pendingDelete.title}” will be permanently removed. This cannot be undone.`}
          confirmLabel="Delete task"
          destructive
          pending={remove.isPending}
          error={remove.error?.message}
          onConfirm={() => remove.mutate()}
          onCancel={() => setPendingDelete(null)}
        />
      ) : null}
    </>
  );
}
