import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCanWrite } from "@/lib/os-permissions";
import type { Tables } from "@/integrations/supabase/types";
import { OsActionButton, OsActions } from "./os-actions";
import { OsButton, OsDialog, OsInput, OsSelect } from "./os-form";
import { labelize } from "./os-ui";

export function ProjectStatusButton({ project }: { project: Tables<"projects"> }) {
  const { data: canWrite = false } = useCanWrite("projects");
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(project.status);
  const [progress, setProgress] = useState(String(project.progress));
  const [expectedUpdate, setExpectedUpdate] = useState(project.updated_at);
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: async () => {
      const percent = Number(progress);
      if (!progress.trim() || !Number.isInteger(percent) || percent < 0 || percent > 100)
        throw new Error("Enter progress as a whole number from 0 to 100.");
      const result = await supabase
        .from("projects")
        .update({
          status,
          progress: status === "COMPLETE" ? 100 : percent,
          actual_completion:
            status === "COMPLETE"
              ? (project.actual_completion ?? new Date().toISOString().slice(0, 10))
              : null,
        })
        .eq("id", project.id)
        .eq("updated_at", expectedUpdate)
        .select("id")
        .single();
      if (result.error)
        throw new Error(
          result.error.code === "PGRST116"
            ? "The project changed. Refresh and try again."
            : result.error.message,
        );
    },
    onSuccess: () => {
      setOpen(false);
      for (const key of ["os-project", "os-projects", "os-reports", "os-command-center"])
        void client.invalidateQueries({ queryKey: [key] });
    },
  });
  if (!canWrite) return null;
  return (
    <>
      <OsActionButton
        action="edit"
        onClick={() => {
          setStatus(project.status);
          setProgress(String(project.progress));
          setExpectedUpdate(project.updated_at);
          save.reset();
          setOpen(true);
        }}
      >
        Update project status
      </OsActionButton>
      {open ? (
        <OsDialog
          title="Update project status"
          onClose={() => {
            if (!save.isPending) setOpen(false);
          }}
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            <OsSelect
              label="Project status"
              value={status}
              disabled={save.isPending}
              onChange={(e) => setStatus(e.target.value as typeof status)}
            >
              {(
                [
                  "PRECONSTRUCTION",
                  "SCHEDULED",
                  "ACTIVE",
                  "ON_HOLD",
                  "PUNCH_LIST",
                  "COMPLETE",
                  "CANCELLED",
                ] as const
              ).map((s) => (
                <option key={s} value={s}>
                  {labelize(s)}
                </option>
              ))}
            </OsSelect>
            <OsInput
              label="Progress (%)"
              type="number"
              min="0"
              max="100"
              step="1"
              required
              value={status === "COMPLETE" ? "100" : progress}
              disabled={save.isPending || status === "COMPLETE"}
              onChange={(e) => setProgress(e.target.value)}
            />
            <p className="text-sm text-muted-foreground">
              Completing or cancelling makes project material tracking read only. Reopening allows
              progress updates again. The original accepted budget always stays locked.
            </p>
            {save.error ? (
              <p role="alert" className="text-sm text-destructive">
                {save.error.message}
              </p>
            ) : null}
            <OsActions>
              <OsButton type="submit" disabled={save.isPending}>
                {save.isPending ? "Saving…" : "Save project status"}
              </OsButton>
              <OsButton
                type="button"
                variant="ghost"
                disabled={save.isPending}
                onClick={() => setOpen(false)}
              >
                Cancel
              </OsButton>
            </OsActions>
          </form>
        </OsDialog>
      ) : null}
    </>
  );
}
