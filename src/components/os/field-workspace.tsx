import { SupplierHandoff } from "./material-choices";
import { FieldMaterialEntry, Materials } from "@/components/os/field-material-entry";
import { useCanWrite } from "@/lib/os-permissions";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { Tables } from "@/integrations/supabase/types";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CalendarDays, ClipboardList, PackageCheck, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

const STAGES = [
  { value: "draft", label: "Draft" },
  { value: "ready_for_walkthrough", label: "Ready for walkthrough" },
  { value: "client_signed", label: "Client signed" },
  { value: "sent_to_vendor", label: "Sent to vendor" },
  { value: "assigned_to_coordinator", label: "Assigned to coordinator" },
] as const;

type Mode = "orders" | "lists";
type Order = Tables<"work_orders">;
const select = "h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm";
export function FieldWorkspace({ job }: { job?: { id: string; name: string } }) {
  const [linkedId, setLinkedId] = useState("");
  const Heading = job ? "h2" : "h1";
  const qc = useQueryClient();
  const write = useCanWrite("projects").data === true;
  const [mode, setMode] = useState<Mode>("orders"),
    [filter, setFilter] = useState(job?.id ?? ""),
    [search, setSearch] = useState("");
  const [draft, setDraft] = useState<{ mode: Mode; order?: Order } | null>(null),
    [project, setProject] = useState(""),
    [saving, setSaving] = useState(false);
  const projects = useQuery({
    queryKey: ["wo-projects", job?.id],
    initialData: job ? [job] : undefined,
    enabled: !job,
    queryFn: async () =>
      (await supabase.from("projects").select("id,name").order("name").throwOnError()).data,
  });
  const team = useQuery({
    queryKey: ["wo-team"],
    queryFn: async () =>
      (await supabase.from("profiles").select("id,full_name").order("full_name").throwOnError())
        .data,
  });
  const orders = useQuery({
    queryKey: ["work-orders", job?.id],
    queryFn: async () => {
      const request = supabase.from("work_orders").select("*");
      if (job) request.eq("project_id", job.id);
      return (await request.order("created_at", { ascending: false }).throwOnError()).data;
    },
  });
  const lists = useQuery({
    queryKey: ["field-lists", job?.id],
    queryFn: async () => {
      const request = supabase.from("material_lists").select("*,material_list_items(*)");
      if (job) request.eq("project_id", job.id);
      return (await request.order("created_at", { ascending: false }).throwOnError()).data;
    },
  });
  const queries = [projects, team, orders, lists];
  const projectName = (id: string | null) =>
    projects.data?.find((p) => p.id === id)?.name ?? (id ? "Unknown project" : "No project");
  const owner = (id: string | null) =>
    team.data?.find((t) => t.id === id)?.full_name ?? "Unassigned";
  const options = projects.data?.map((p) => (
    <option key={p.id} value={p.id}>
      {p.name}
    </option>
  ));
  function start(order?: Order) {
    setProject(order?.project_id ?? filter);
    setDraft(order ? { mode: "lists", order } : { mode });
  }
  async function create(form: HTMLFormElement) {
    if (!draft || !write || saving) return;
    const data = new FormData(form);
    const field = (name: string) => String(data.get(name) ?? "").trim();
    const common = {
      title: field("title"),
      project_id: job?.id ?? (project || null),
      assigned_to: field("assigned") || null,
      due_date: field("due") || null,
    };
    if (!common.title) {
      toast.error("Enter a title.");
      return;
    }
    setSaving(true);
    try {
      if (draft.mode === "orders") {
        await supabase
          .from("work_orders")
          .insert({
            ...common,
            scope_summary: field("scope"),
            work_order_number: "WO-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
          })
          .throwOnError();
      } else {
        const id = field("order");
        if (id && !orders.data?.some((o) => o.id === id && o.project_id === common.project_id))
          throw Error("Project mismatch");
        await supabase
          .from("material_lists")
          .insert({ ...common, work_order_id: id || null })
          .throwOnError();
      }
      await qc.invalidateQueries({
        queryKey: [draft.mode === "orders" ? "work-orders" : "field-lists"],
      });
      setMode(draft.mode);
      setDraft(null);
      setLinkedId("");
      setFilter(job?.id ?? project);
      setSearch("");
      toast.success("Draft saved.");
    } catch {
      toast.error("Could not confirm the draft. Check the project and try again.");
    } finally {
      setSaving(false);
    }
  }
  async function changeStage(list: Tables<"material_lists">, stage: string) {
    if (!write || saving || list.stage === stage) return;
    if (
      !window.confirm(
        `Record “${STAGES.find((s) => s.value === stage)?.label}” for ${list.title}? Only record completed actions. This does not collect a signature or send an order.`,
      )
    )
      return;
    setSaving(true);
    try {
      await supabase
        .from("material_lists")
        .update(
          stage === "client_signed"
            ? { stage, client_signed_at: new Date().toISOString() }
            : { stage },
        )
        .eq("id", list.id)
        .eq("stage", list.stage)
        .eq("selection_revision", list.selection_revision)
        .select("id")
        .single()
        .throwOnError();
      toast.success("Stage recorded.");
    } catch {
      toast.error("Unable to update. Check the current stage.");
    } finally {
      setSaving(false);
      void lists.refetch();
    }
  }
  const visible = (r: Order | Tables<"material_lists">) =>
    (!filter || r.project_id === filter) &&
    (!linkedId || !("work_order_id" in r) || r.work_order_id === linkedId) &&
    [
      r.title,
      projectName(r.project_id),
      owner(r.assigned_to),
      "work_order_number" in r
        ? r.work_order_number
        : orders.data?.find((o) => o.id === r.work_order_id)?.work_order_number,
    ]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  const work = orders.data?.filter(visible) ?? [],
    materials = lists.data?.filter(visible) ?? [];
  const isOrder = mode === "orders";
  const meta = (r: Order | Tables<"material_lists">) => (
    <p className="text-sm text-muted-foreground mt-1">
      {projectName(r.project_id)} · {owner(r.assigned_to)}
      {r.due_date && (
        <span className="mt-2 flex items-center gap-1.5">
          <CalendarDays className="size-4" aria-hidden="true" />
          <time dateTime={r.due_date}>
            Due{" "}
            {new Date(r.due_date + "T00:00:00").toLocaleDateString("en-US", {
              weekday: "short",
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </time>
        </span>
      )}
    </p>
  );
  return (
    <section className="mx-auto w-full max-w-4xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Heading className="border-l-4 border-accent pl-3 text-xl sm:text-2xl font-semibold tracking-tight">
            Work Orders &amp; Material Lists
          </Heading>
          <p className="mt-2 text-sm text-muted-foreground">
            Plan the work, then confirm materials for the walkthrough.
          </p>
        </div>
        {write && (
          <Button className="min-h-11 rounded-lg w-full sm:w-auto" onClick={() => start()}>
            <Plus className="size-4" />
            {isOrder ? "New work order" : "New material list"}
          </Button>
        )}
      </header>
      <div className={job ? "grid gap-2" : "grid gap-2 sm:grid-cols-[1fr_2fr] [&>*]:rounded-lg"}>
        {!job && (
          <select
            className={select}
            aria-label="Filter by project"
            value={filter}
            onChange={(e) => {
              setLinkedId("");
              setFilter(e.target.value);
            }}
          >
            <option value="">All projects</option>
            {options}
          </select>
        )}
        <Input
          type="search"
          className="h-10"
          aria-label="Search records"
          placeholder="Search by title, person or order number"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="flex gap-4 border-b">
        {(["orders", "lists"] as const).map((m) => (
          <button
            key={m}
            aria-pressed={mode === m}
            className="flex items-center gap-1.5 border-b-2 border-transparent py-3 text-sm font-medium text-muted-foreground aria-pressed:border-accent aria-pressed:text-foreground"
            onClick={() => {
              setMode(m);
              setLinkedId("");
            }}
          >
            {m === "orders" ? (
              <>
                <ClipboardList className="hidden size-4 sm:block" />
                Work orders{" "}
                <span className="rounded-full bg-muted px-2 text-xs">{work.length}</span>
              </>
            ) : (
              <>
                <PackageCheck className="hidden size-4 sm:block" />
                Material lists{" "}
                <span className="rounded-full bg-muted px-2 text-xs">{materials.length}</span>
              </>
            )}
          </button>
        ))}
      </div>
      {linkedId && (
        <Button variant="outline" onClick={() => setLinkedId("")}>
          Show all lists · Clear {orders.data?.find((o) => o.id === linkedId)?.work_order_number}{" "}
          filter
        </Button>
      )}
      {queries.some((q) => q.isError) ? (
        <div role="alert">
          Some records could not load.{" "}
          <Button variant="outline" onClick={() => queries.forEach((q) => void q.refetch())}>
            Retry
          </Button>
        </div>
      ) : queries.some((q) => q.isPending) ? (
        <p role="status">Loading project records…</p>
      ) : !(isOrder ? work : materials).length ? (
        <div className="py-12 text-center text-sm text-muted-foreground">
          {search || linkedId || (filter && !job) ? (
            <Button
              variant="outline"
              onClick={() => {
                setLinkedId("");
                setFilter(job?.id ?? "");
                setSearch("");
              }}
            >
              No matches · Clear filters
            </Button>
          ) : isOrder ? (
            "No work orders yet."
          ) : (
            "No lists yet. Start one from a work order or create a separate list."
          )}
        </div>
      ) : (
        <div className="divide-y rounded-xl border bg-card [overflow-wrap:anywhere]">
          {isOrder
            ? work.map((o) => (
                <article key={o.id} className="p-5 space-y-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {o.work_order_number}
                    <Badge className="capitalize rounded-full" variant="secondary">
                      {o.status.replaceAll("_", " ")}
                    </Badge>
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold">{o.title}</h2>
                    {meta(o)}
                  </div>
                  {o.scope_summary && (
                    <p className="text-sm whitespace-pre-wrap">{o.scope_summary}</p>
                  )}
                  <div className="flex gap-2 flex-wrap">
                    {lists.data?.some(
                      (l) => l.work_order_id === o.id && l.project_id === o.project_id,
                    ) && (
                      <Button
                        className="min-h-10 rounded-lg"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setLinkedId(o.id);
                          setSearch("");
                          setMode("lists");
                        }}
                      >
                        View lists
                      </Button>
                    )}
                    {write && (
                      <Button
                        className="min-h-10 rounded-lg"
                        size="sm"
                        variant="outline"
                        onClick={() => start(o)}
                      >
                        <ClipboardList className="size-4 text-accent" />
                        Create linked list
                      </Button>
                    )}
                  </div>
                </article>
              ))
            : materials.map((l) => {
                const pending = l.material_list_items.filter(
                  (it) =>
                    Array.isArray(it.alternatives) && it.alternatives.length && !it.selected_option,
                ).length;
                const linked = orders.data?.find(
                  (o) => o.id === l.work_order_id && o.project_id === l.project_id,
                );
                return (
                  <article key={l.id} className="p-5 space-y-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Badge className="capitalize rounded-full" variant="secondary">
                        {STAGES.find((s) => s.value === l.stage)?.label ?? l.stage}
                      </Badge>
                      {linked?.work_order_number}
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold">{l.title}</h2>
                      {meta(l)}
                      {pending > 0 && (
                        <p className="text-sm mt-2 font-medium">
                          {pending} {pending === 1 ? "choice" : "choices"} pending ·{" "}
                          {l.stage === "draft"
                            ? "Select during walkthrough"
                            : "Choose before signing"}
                        </p>
                      )}
                    </div>
                    {l.material_list_items.length > 0 ? (
                      <details>
                        <summary className="cursor-pointer text-sm font-medium">
                          {l.material_list_items.length}{" "}
                          {l.material_list_items.length === 1 ? "material line" : "material lines"}
                        </summary>
                        <Materials
                          list={l}
                          write={write}
                          items={[...l.material_list_items].sort(
                            (a, b) => a.sort_order - b.sort_order,
                          )}
                        />
                      </details>
                    ) : (
                      <p className="text-sm text-muted-foreground">No materials recorded.</p>
                    )}
                    {l.client_signed_at && !pending && (
                      <SupplierHandoff items={l.material_list_items} listId={l.id} write={write} />
                    )}
                    {write && (
                      <div className="flex flex-wrap gap-3 items-center">
                        {l.stage === "draft" && !l.client_signed_at && !l.client_signed_by && (
                          <FieldMaterialEntry
                            list={l}
                            project={projectName(l.project_id)}
                            items={l.material_list_items}
                          />
                        )}
                        {l.material_list_items.length > 0 &&
                          (!l.client_signed_by || l.client_signed_at) &&
                          (l.client_signed_at ||
                            ["draft", "ready_for_walkthrough"].includes(l.stage)) && (
                            <details>
                              <summary className="text-sm cursor-pointer text-muted-foreground">
                                Record stage
                              </summary>
                              <div className="flex flex-wrap gap-2 mt-2">
                                {STAGES.filter((s) => {
                                  if (s.value === l.stage) return false;
                                  if (l.client_signed_at)
                                    return (
                                      s.value === "assigned_to_coordinator" ||
                                      s.value === "sent_to_vendor"
                                    );
                                  if (
                                    l.client_signed_by ||
                                    [
                                      "sent_to_vendor",
                                      "assigned_to_coordinator",
                                      "client_signed",
                                    ].includes(l.stage)
                                  )
                                    return false;
                                  if (l.stage === "draft")
                                    return (
                                      s.value === "ready_for_walkthrough" &&
                                      l.material_list_items.length > 0
                                    );
                                  return (
                                    s.value === "draft" ||
                                    (s.value === "client_signed" &&
                                      pending === 0 &&
                                      l.material_list_items.length > 0)
                                  );
                                }).map((s) => (
                                  <Button
                                    key={s.value}
                                    disabled={saving}
                                    className="min-h-10 rounded-lg"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => changeStage(l, s.value)}
                                  >
                                    {s.label}
                                  </Button>
                                ))}
                              </div>
                            </details>
                          )}
                      </div>
                    )}
                  </article>
                );
              })}
        </div>
      )}
      <Dialog
        open={!!draft}
        onOpenChange={(v) => {
          if (!v && !saving) setDraft(null);
        }}
      >
        {draft && (
          <DialogContent className="w-[calc(100%-1rem)] max-h-[90dvh] overflow-y-auto rounded-xl [&>*]:min-w-0">
            <DialogTitle>
              New {draft.mode === "orders" ? "work order" : "material list"}
            </DialogTitle>
            <DialogDescription>
              {draft.order
                ? "Project and assignment copied from " + draft.order.work_order_number
                : "Start with a title. Add the details you know."}
            </DialogDescription>
            <form
              className="grid gap-4 text-sm [&>label]:grid [&>label]:gap-1 [&>label]:min-w-0"
              onSubmit={(e) => {
                e.preventDefault();
                void create(e.currentTarget);
              }}
            >
              <label>
                Title
                <Input
                  name="title"
                  required
                  defaultValue={draft.order ? draft.order.title + " materials" : ""}
                />
              </label>
              <label>
                Project
                <select
                  className={select}
                  value={project}
                  disabled={!!draft.order || !!job}
                  onChange={(e) => setProject(e.target.value)}
                >
                  <option value="">No project yet</option>
                  {options}
                </select>
              </label>
              {draft.mode === "orders" ? (
                <label>
                  Scope
                  <Textarea
                    name="scope"
                    placeholder="Work area, tasks and completion requirements"
                  />
                </label>
              ) : (
                <label>
                  Work order
                  <select
                    className={select}
                    name="order"
                    key={project}
                    defaultValue={draft.order?.id ?? ""}
                  >
                    <option value="">Separate list</option>
                    {orders.data
                      ?.filter((o) => o.project_id === (project || null))
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.work_order_number} · {o.title}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <label>
                Assigned to
                <select
                  className={select}
                  name="assigned"
                  defaultValue={draft.order?.assigned_to ?? ""}
                >
                  <option value="">Unassigned</option>
                  {team.data?.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Due date
                <Input type="date" name="due" defaultValue={draft.order?.due_date ?? ""} />
              </label>
              <Button disabled={saving || !write}>{saving ? "Saving…" : "Save draft"}</Button>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
