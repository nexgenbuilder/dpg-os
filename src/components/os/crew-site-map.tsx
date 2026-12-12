import { entryLabel, type SiteEntry } from "@/lib/site-agenda";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { readCompleteRows } from "@/lib/agent-core/complete-rows";
import { supabase } from "@/lib/release-client";
import { useCanWrite } from "@/lib/os-permissions";
import { frame, locateSite, validPoint, viewport, type Point, type Site } from "@/lib/crew-map";
import type { crewDay } from "@/lib/crew-calendar";
import { OsButton, OsSelect } from "./os-form";

type Props = {
  entries?: SiteEntry[];
  userId: string;
  date: string;
  projectNames: Map<string, string>;
  names: Map<string, string>;
  sites: ReturnType<typeof crewDay>["sites"];
  disabled: boolean;
  plan: (id: string) => void;
};
export function CrewSiteMap(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border p-3 text-sm">
      <button
        type="button"
        aria-expanded={open}
        className="flex w-full justify-between font-medium"
        onClick={() => setOpen(!open)}
      >
        Job-site map <span className="text-accent">{open ? "Hide" : "Show"}</span>
      </button>
      {!open ? (
        <p className="mt-1 text-xs text-muted-foreground">
          Scheduled crews by site. Opening loads the visible map area from OpenStreetMap.
        </p>
      ) : (
        <SitePanel key={props.date} {...props} />
      )}
    </div>
  );
}
export function SitePanel({
  entries = [],
  userId,
  date,
  projectNames,
  names,
  sites,
  disabled,
  plan,
}: Props) {
  const permission = useCanWrite("projects");
  const key = ["crew-map-sites", userId];
  const records = useQuery({
    queryKey: key,
    queryFn: () =>
      readCompleteRows((from, to) =>
        supabase.from("crew_map_sites").select("*", { count: "exact" }).order("id").range(from, to),
      ),
  });
  const [all, setAll] = useState(true);
  const [selected, setSelected] = useState("");
  const [view, setView] = useState<{ center: Point; zoom: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<Site | null>(null);
  const [draft, setDraft] = useState<Point | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: async ({ row, p }: { row: Site; p: Point | null }) => {
      if (!row.property_id || !row.city || (p && !validPoint(p)))
        throw Error("Check the project and pin.");
      const result = await supabase.rpc("record_crew_site_pin", {
        _project: row.id,
        _property: row.property_id,
        _city: row.city,
        _revision: row.revision,
        _latitude: p?.lat ?? null,
        _longitude: p?.lon ?? null,
      });
      if (result.error || result.data !== row.revision + 1)
        throw Error("Could not confirm the pin. Refresh the site and review the current location.");
    },
    onSettled: async () => {
      setDraft(null);
      setEditing(null);
      await qc.invalidateQueries({ queryKey: key });
    },
  });
  const scheduled = new Set([...sites.keys(), ...entries.map((e) => e.project_id)]);
  const rows = (records.data ?? [])
    .filter(
      (s) =>
        projectNames.has(s.id) &&
        (scheduled.has(s.id) || (all && !["COMPLETE", "CANCELLED"].includes(s.status))),
    )
    .sort(
      (a, b) =>
        Number(scheduled.has(b.id)) - Number(scheduled.has(a.id)) || a.id.localeCompare(b.id),
    );
  const active = rows.find((r) => r.id === selected) ?? rows[0];
  const points = rows.flatMap((s) => {
    const p = locateSite(s);
    return p ? [p] : [];
  });
  const { center, zoom } = view ?? frame(points, width, 320);
  const map = viewport(center, zoom, width, 320);
  const marker = draft ? map.position(draft) : null;
  const visible =
    marker && marker.left >= 0 && marker.left <= width && marker.top >= 0 && marker.top <= 320;
  const members = active ? (sites.get(active.id) ?? []) : [];
  const missing = [...scheduled].filter((id) => id && !rows.some((s) => s.id === id)).length;
  const showMap = !!rows.length && !records.error;
  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, [showMap]);
  function choose(id: string) {
    setSelected(id);
    setDraft(null);
    setEditing(null);
    save.reset();
    const site = rows.find((s) => s.id === id);
    const p = site && locateSite(site);
    setView(p ? { center: p, zoom: p.exact ? 16 : 13 } : null);
  }
  function pan(dx: number, dy: number) {
    const p = map.at(width / 2 + dx, 160 + dy);
    if (validPoint(p)) setView({ center: p, zoom });
  }
  if (records.error)
    return (
      <p role="alert">
        Map unavailable.{" "}
        <button className="underline" onClick={() => void records.refetch()}>
          Retry
        </button>
      </p>
    );
  if (!records.data) return <p>Loading sites…</p>;
  return (
    <div className="mt-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>
          {date} · {rows.length} sites
        </strong>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={!all}
            disabled={save.isPending}
            onChange={() => {
              setAll(!all);
              setSelected("");
              setView(null);
              setEditing(null);
              setDraft(null);
              save.reset();
            }}
          />
          Scheduled only
        </label>
      </div>
      {missing > 0 && (
        <p>{missing} assigned projects outside the demo map. See daily list below.</p>
      )}
      {!active ? (
        <p>No matching sites for this date.</p>
      ) : (
        <>
          <OsSelect
            label="Focus on a project"
            value={active.id}
            disabled={save.isPending}
            onChange={(e) => choose(e.target.value)}
          >
            {rows.map((s, i) => (
              <option key={s.id} value={s.id}>
                {i + 1} · {projectNames.get(s.id)} · {sites.get(s.id)?.length ?? 0} assigned
              </option>
            ))}
          </OsSelect>
          <div className="flex flex-wrap items-center gap-1">
            <OsButton
              variant="ghost"
              aria-label="Zoom out"
              disabled={zoom <= 5}
              onClick={() => setView({ center, zoom: zoom - 1 })}
            >
              −
            </OsButton>
            <OsButton
              variant="ghost"
              aria-label="Zoom in"
              disabled={zoom >= 18}
              onClick={() => setView({ center, zoom: zoom + 1 })}
            >
              +
            </OsButton>
            <OsButton variant="ghost" onClick={() => setView(null)}>
              Fit sites
            </OsButton>
            {(
              [
                ["←", -1, 0, "west"],
                ["↑", 0, -1, "north"],
                ["↓", 0, 1, "south"],
                ["→", 1, 0, "east"],
              ] as const
            ).map(([icon, x, y, label]) => (
              <button
                type="button"
                className="size-9 rounded border"
                key={label}
                aria-label={"Pan " + label}
                onClick={() => pan((x * width) / 3, y * 100)}
              >
                {icon}
              </button>
            ))}
          </div>
          <div
            ref={container}
            className={
              "relative h-[320px] overflow-hidden rounded-lg bg-stone-200 " +
              (editing ? "cursor-crosshair" : "")
            }
            onClick={(e) => {
              if (!editing || save.isPending) return;
              const rect = e.currentTarget.getBoundingClientRect();
              setDraft(map.at(e.clientX - rect.left, e.clientY - rect.top));
            }}
          >
            {width > 0 &&
              map.tiles.map((t) => (
                <img
                  key={t.url}
                  alt=""
                  draggable={false}
                  referrerPolicy="strict-origin-when-cross-origin"
                  className="pointer-events-none absolute size-64 max-w-none"
                  style={{ left: t.left, top: t.top, width: 256, height: 256 }}
                  src={t.url}
                  onError={() => setFailed(true)}
                />
              ))}
            {width > 0 &&
              rows.map((s, i) => {
                const p = locateSite(s);
                if (!p) return null;
                const count = sites.get(s.id)?.length ?? 0;
                const pos = map.position(p);
                if (pos.left < 0 || pos.left > width || pos.top < 0 || pos.top > 320) return null;
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={
                      projectNames.get(s.id) +
                      " · " +
                      count +
                      " assigned · " +
                      (p.exact ? "saved pin" : "city only")
                    }
                    aria-pressed={active.id === s.id}
                    disabled={save.isPending}
                    className={
                      "absolute size-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white font-bold shadow-md " +
                      (scheduled.has(s.id)
                        ? "bg-emerald-800 text-white"
                        : "bg-white text-stone-900") +
                      (active.id === s.id ? " z-10 ring-2 ring-orange-600" : "") +
                      (editing ? " pointer-events-none" : "")
                    }
                    style={pos}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!editing) choose(s.id);
                    }}
                  >
                    {i + 1}
                  </button>
                );
              })}
            {editing && draft && (
              <span
                className="absolute z-20 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-orange-600"
                style={map.position(draft)}
              />
            )}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-0 right-0 z-30 bg-white px-1 text-xs text-black underline"
            >
              © OpenStreetMap contributors
            </a>
          </div>
          {failed && (
            <p role="alert">
              Street tiles unavailable. Use the project list to review assignments.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Green · crew, visit or deadline. White · no scheduled activity.{" "}
            {rows.filter((s) => !locateSite(s)?.exact).length} of {rows.length} sites lack a saved
            pin. City markers are approximate. Scheduled locations only.
          </p>
          <div className="space-y-2 rounded-lg border p-3">
            <Link
              to="/os/projects/$id"
              params={{ id: active.id }}
              className="font-medium underline"
            >
              {projectNames.get(active.id)}
            </Link>
            <p>
              {active.city} ·{" "}
              {locateSite(active)?.exact
                ? "Saved site pin"
                : locateSite(active)
                  ? "Approximate city center"
                  : "Location missing"}{" "}
              · {members.length} assigned
            </p>
            {entries
              .filter((e) => e.project_id === active.id)
              .map((e) => (
                <p key={e.id} className="break-words">
                  {entryLabel(e)} · {e.partner && e.partner + " · "}
                  {e.subject}
                </p>
              ))}
            {members.map((m) => (
              <p key={m.id}>
                {names.get(m.id) ?? "Unavailable"} · {Math.floor(m.minutes / 60)}h {m.minutes % 60}m
                planned
              </p>
            ))}
            {!["COMPLETE", "CANCELLED"].includes(active.status) && (
              <div className="flex flex-wrap gap-2">
                <OsButton
                  disabled={disabled || !!editing || save.isPending}
                  onClick={() => plan(active.id)}
                >
                  Plan crew here
                </OsButton>
                {permission.data && active.property_id && active.city && !editing && (
                  <>
                    <OsButton
                      variant="ghost"
                      disabled={save.isPending || failed}
                      onClick={() => {
                        choose(active.id);
                        setEditing(active);
                      }}
                    >
                      Place site pin
                    </OsButton>
                    {active.latitude !== null && (
                      <OsButton
                        variant="ghost"
                        disabled={save.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              "Clear the saved pin for " + projectNames.get(active.id) + "?",
                            )
                          )
                            save.mutate({ row: active, p: null });
                        }}
                      >
                        Clear pin
                      </OsButton>
                    )}
                  </>
                )}
              </div>
            )}
            {editing && editing.id === active.id && (
              <div className="space-y-2">
                <p>
                  Zoom to level 15 or closer (currently {zoom}) and tap the site, or use the map
                  center. Only save synthetic demo locations.
                </p>
                <OsButton
                  variant="ghost"
                  disabled={save.isPending}
                  onClick={() => setDraft(center)}
                >
                  Use map center
                </OsButton>
                {draft && (
                  <p>
                    {draft.lat.toFixed(6)}, {draft.lon.toFixed(6)}
                  </p>
                )}
                <OsButton
                  disabled={
                    !visible ||
                    !draft ||
                    !validPoint(draft) ||
                    failed ||
                    zoom < 15 ||
                    save.isPending
                  }
                  onClick={() => {
                    if (
                      draft &&
                      window.confirm(
                        "Save this shared pin for " + projectNames.get(active.id) + "?",
                      )
                    )
                      save.mutate({ row: editing, p: draft });
                  }}
                >
                  Save pin
                </OsButton>
                <OsButton
                  variant="ghost"
                  disabled={save.isPending}
                  onClick={() => {
                    setEditing(null);
                    setDraft(null);
                  }}
                >
                  Cancel
                </OsButton>
              </div>
            )}
            {save.error && <p role="alert">{save.error.message}</p>}
            {save.isSuccess && <p role="status">Site location updated.</p>}
          </div>
        </>
      )}
    </div>
  );
}
