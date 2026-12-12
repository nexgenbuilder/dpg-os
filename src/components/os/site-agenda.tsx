import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/release-client";
import { useCanWrite } from "@/lib/os-permissions";
import { readCompleteRows } from "@/lib/agent-core/complete-rows";
import { clock, minuteOfDay, entryLabel, type SiteEntry } from "@/lib/site-agenda";
import { OsButton, OsInput, OsSelect } from "./os-form";

type Props = {
  date: string;
  userId: string;
  items: SiteEntry[];
  projects: { id: string; name: string; project_code: string; status?: string }[];
};
export function SiteAgenda({ date, userId, items, projects }: Props) {
  const canEdit = useCanWrite("projects").data === true;
  const jobs = projects.filter(
    (p) =>
      p.project_code?.startsWith("DEMO-P-") && p.status !== "CANCELLED" && p.status !== "COMPLETE",
  );
  const [edit, setEdit] = useState<SiteEntry | "new" | null>(null);
  const [notice, setNotice] = useState("");
  const [kind, setKind] = useState("delivery"),
    [project, setProject] = useState(""),
    [company, setCompany] = useState(""),
    [subject, setSubject] = useState("");
  const [day, setDay] = useState(date),
    [from, setFrom] = useState("08:00"),
    [to, setTo] = useState("09:00");
  const [visit, setVisit] = useState("");
  const qc = useQueryClient();
  const partners = useQuery({
    queryKey: ["agenda-companies", userId, kind],
    enabled: edit === "new" && canEdit,
    queryFn: () =>
      readCompleteRows((lo, hi) => {
        const q =
          kind === "delivery"
            ? supabase.from("vendors").select("id,name", { count: "exact" }).eq("is_active", true)
            : supabase
                .from("subcontractors")
                .select("id,name", { count: "exact" })
                .eq("status", "ACTIVE");
        return q.order("name").order("id").range(lo, hi);
      }),
  });
  const save = useMutation({
    mutationFn: async ({
      entry,
      state,
    }: {
      entry: SiteEntry | "new";
      state: "planned" | "confirmed" | "canceled";
    }) => {
      const old = entry === "new" ? null : entry;
      const planning = state === "planned";
      const starts = planning ? minuteOfDay(from) : old?.starts,
        ends = planning ? minuteOfDay(to) : old?.ends;
      if (starts == null || ends == null || starts < 0 || ends <= starts)
        throw Error("Choose a valid time window.");
      const revision = old?.revision ?? 0;
      const result = await supabase.rpc("record_site_visit", {
        _visit: old?.visit_id ?? visit,
        _revision: revision,
        _project: old?.project_id ?? project,
        _kind: old?.kind ?? kind,
        _partner: old?.partner ?? company.trim(),
        _subject: old?.subject ?? subject.trim(),
        _day: planning ? day : date,
        _starts: starts,
        _ends: ends,
        _state: state,
      });
      if (result.error || result.data !== revision + 1)
        throw Error(
          result.error?.message === "Overlapping visit"
            ? "That company has a conflicting appointment. Check the date and time."
            : "Unable to verify the change. Check the refreshed agenda before retrying.",
        );
      return planning
        ? "Planned for " + day + " · " + from + "–" + to
        : state === "confirmed"
          ? "Marked confirmed."
          : "Appointment canceled.";
    },
    onSuccess: (message) => {
      setEdit(null);
      setNotice(message);
    },
    onSettled: async () => {
      await qc.invalidateQueries({ queryKey: ["site-agenda", userId] });
    },
  });
  function begin(row: SiteEntry | "new") {
    save.reset();
    setNotice("");
    setEdit(row);
    setDay(date);
    if (row === "new") {
      setVisit(crypto.randomUUID());
      setProject("");
      setKind("delivery");
      setSubject("");
      setCompany("");
      setFrom("08:00");
      setTo("09:00");
    } else {
      setFrom(clock(row.starts!));
      setTo(clock(row.ends!));
    }
  }
  const busy = save.isPending;
  const label = (id: string) => projects.find((j) => j.id === id)?.name ?? "Project unavailable";
  return (
    <section className="space-y-3 rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>Site agenda · {date}</strong>
        {canEdit && !edit && (
          <OsButton variant="ghost" disabled={busy || !jobs.length} onClick={() => begin("new")}>
            Add visit or delivery
          </OsButton>
        )}
      </div>
      {!items.length && !edit && (
        <p className="text-muted-foreground">No visits, deliveries or deadlines for this day.</p>
      )}
      {items.map((e) => (
        <div key={e.id} className="space-y-1 border-t pt-2">
          <p className="text-xs text-muted-foreground">{entryLabel(e)}</p>
          <p className="break-words font-medium">
            {e.partner && e.partner + " · "}
            {e.subject}
          </p>
          <Link className="underline" to="/os/projects/$id" params={{ id: e.project_id }}>
            {label(e.project_id)}
          </Link>
          {canEdit && e.visit_id && !edit && (
            <div className="flex flex-wrap gap-3 py-1">
              {e.state === "planned" && (
                <button
                  type="button"
                  className="underline"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Record that " +
                          e.partner +
                          " confirmed this window? This won't contact anyone or log a receipt.",
                      )
                    )
                      save.mutate({ entry: e, state: "confirmed" });
                  }}
                >
                  Mark confirmed
                </button>
              )}
              <button type="button" className="underline" disabled={busy} onClick={() => begin(e)}>
                Reschedule
              </button>
              <button
                type="button"
                className="underline"
                disabled={busy}
                onClick={() => {
                  if (
                    window.confirm(
                      "Cancel " +
                        e.subject +
                        " with " +
                        e.partner +
                        " on this calendar? No notification will be sent.",
                    )
                  )
                    save.mutate({ entry: e, state: "canceled" });
                }}
              >
                Cancel visit
              </button>
            </div>
          )}
        </div>
      ))}
      {canEdit && edit && (
        <fieldset className="space-y-3" disabled={busy}>
          {edit === "new" ? (
            <>
              <OsSelect
                label="Appointment"
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value);
                  setCompany("");
                }}
              >
                <option value="delivery">Material delivery</option>
                <option value="subcontractor">Subcontractor visit</option>
              </OsSelect>
              <OsSelect
                label="Job site"
                value={project}
                onChange={(e) => setProject(e.target.value)}
              >
                <option value="">Choose a project</option>
                {jobs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.project_code} · {p.name}
                  </option>
                ))}
              </OsSelect>
              <OsInput
                label={kind === "delivery" ? "Supplier" : "Subcontractor"}
                value={company}
                list="site-partners"
                maxLength={100}
                onChange={(e) => setCompany(e.target.value)}
              />
              <datalist id="site-partners">
                {partners.data?.map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>
              {partners.error && <p>Company list unavailable. Enter the name manually.</p>}
              <OsInput
                label={kind === "delivery" ? "Materials and order reference" : "Work to perform"}
                maxLength={160}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </>
          ) : (
            <p>
              {label(edit.project_id)} · {edit.partner} · {edit.subject}. Rescheduling returns this
              visit to planned.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <OsInput
              label="Pacific date"
              className="col-span-2 sm:col-span-1"
              type="date"
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
            <OsInput
              label="From"
              type="time"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
            <OsInput label="Until" type="time" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <p className="text-xs text-muted-foreground">
            Internal plan only. No messages, orders or receipts will be created.
          </p>
          {minuteOfDay(to) <= minuteOfDay(from) && (
            <p role="alert">End time must be later on the same day.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <OsButton
              disabled={
                !day ||
                minuteOfDay(from) < 0 ||
                minuteOfDay(to) <= minuteOfDay(from) ||
                (edit === "new" && (!project || !company.trim() || !subject.trim()))
              }
              onClick={() => save.mutate({ entry: edit, state: "planned" })}
            >
              Save plan
            </OsButton>
            <OsButton
              variant="ghost"
              onClick={() => {
                setEdit(null);
                save.reset();
              }}
            >
              Discard
            </OsButton>
          </div>
        </fieldset>
      )}
      {notice && <p role="status">{notice}</p>}
      {save.error && <p role="alert">{save.error.message}</p>}
    </section>
  );
}
