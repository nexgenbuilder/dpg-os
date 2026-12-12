import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { readCompleteRows } from "@/lib/agent-core/complete-rows";
import { supabase } from "@/lib/release-client";
import { OsButton, OsInput, OsSelect } from "./os-form";
type Props = {
  userId: string;
  people: { id: string; full_name: string }[];
  selected: string[];
  choose: (ids: string[]) => void;
  disabled: boolean;
};
export function SavedCrews({ userId, people, selected, choose, disabled }: Props) {
  const [name, setName] = useState(""),
    [lead, setLead] = useState("");
  const qc = useQueryClient();
  const queryKey = ["shared-crews", userId];
  const crews = useQuery({
    queryKey,
    queryFn: () =>
      readCompleteRows((from, to) =>
        supabase
          .from("workforce_crews")
          .select("id,name,members,foreman", { count: "exact" })
          .is("archived_at", null)
          .order("name")
          .order("id")
          .range(from, to),
      ),
  });
  const names = new Map(people.map((p) => [p.id, p.full_name]));
  const save = useMutation({
    mutationFn: async (id: string | null) => {
      const res = id
        ? await supabase.rpc("archive_workforce_crew", { _crew: id })
        : await supabase.rpc("save_workforce_crew", {
            _name: name.trim(),
            _foreman: lead,
            _members: selected,
          });
      if (res.error || !res.data)
        throw Error(
          res.error?.code === "23505"
            ? "That crew name is already in use."
            : "Refresh the roster and try again.",
        );
    },
    onSuccess: async (_, id) => {
      if (!id) {
        setName("");
        setLead("");
      }
      await qc.invalidateQueries({ queryKey });
    },
  });
  const busy = disabled || save.isPending || crews.isFetching;
  if (crews.error)
    return <p role="alert">Saved crews unavailable. You can still select people below.</p>;
  return (
    <div className="space-y-2">
      {crews.data?.map((c) => {
        const inactive = c.members.some((id) => !names.has(id));
        return (
          <div className="flex flex-wrap items-center gap-2" key={c.id}>
            <OsButton disabled={busy || inactive} variant="ghost" onClick={() => choose(c.members)}>
              {c.name} · {c.members.length}
            </OsButton>
            <span className="text-xs">
              {inactive ? "Roster changed. Save a new crew." : "Foreman · " + names.get(c.foreman)}
            </span>
            <button
              type="button"
              className="ml-auto text-xs underline"
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm(
                    "Archive " +
                      c.name +
                      "? Existing shifts and current selections will stay in place.",
                  )
                )
                  save.mutate(c.id);
              }}
            >
              Archive
            </button>
          </div>
        );
      })}
      <details>
        <summary className="cursor-pointer text-sm">Save selection as a shared crew</summary>
        <p className="my-2 text-xs text-muted-foreground">
          Select people below first. The foreman belongs to this template. Saving a crew creates no
          shifts.
        </p>
        <div className="grid items-end gap-2 sm:grid-cols-3">
          <OsInput
            label="Crew name"
            maxLength={60}
            value={name}
            disabled={busy}
            onChange={(e) => setName(e.target.value)}
          />
          <OsSelect
            label="Foreman"
            value={selected.includes(lead) ? lead : ""}
            disabled={busy}
            onChange={(e) => setLead(e.target.value)}
          >
            <option value="">Choose a member</option>
            {selected.map((id) => (
              <option key={id} value={id}>
                {names.get(id) ?? "Inactive"}
              </option>
            ))}
          </OsSelect>
          <OsButton
            disabled={
              busy ||
              !name.trim() ||
              !selected.includes(lead) ||
              selected.some((id) => !names.has(id))
            }
            onClick={() => save.mutate(null)}
          >
            Save crew
          </OsButton>
        </div>
      </details>
      {save.error && <p role="alert">{save.error.message}</p>}
    </div>
  );
}
