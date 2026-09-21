import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useCanWrite } from "@/lib/os-permissions";
import { OsActionButton, OsActionLink, OsActions } from "./os-actions";
import { OsButton, OsDialog, OsSelect } from "./os-form";
import { OsField, money } from "./os-ui";
import type { EstimateVersionRow } from "@/lib/estimating/data";
import { ProjectReconciliation } from "./project-reconciliation";

export function EstimateAward({
  version,
  opportunityId,
  propertyId,
}: {
  version: EstimateVersionRow;
  opportunityId: string | null;
  propertyId: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState("");
  const [connecting, setConnecting] = useState(false);
  const { data: estimateWrite = false } = useCanWrite("estimating");
  const { data: projectWrite = false } = useCanWrite("projects");
  const client = useQueryClient();
  const navigate = useNavigate();
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ["estimate-award", version.estimate_id, opportunityId, propertyId],
    queryFn: async () => {
      const budget = await supabase
        .from("project_original_budgets")
        .select("project_id, version_id")
        .eq("estimate_id", version.estimate_id)
        .maybeSingle();
      if (budget.error) throw budget.error;
      const related = opportunityId
        ? await supabase
            .from("projects")
            .select("id, name, project_code, status, contract_value, estimated_cost")
            .eq("opportunity_id", opportunityId)
            .neq("status", "CANCELLED")
        : propertyId
          ? await supabase
              .from("projects")
              .select("id, name, project_code, status, contract_value, estimated_cost")
              .eq("property_id", propertyId)
              .not("status", "in", "(COMPLETE,CANCELLED)")
          : { data: [], error: null };
      if (related.error) throw related.error;
      return { budget: budget.data, projects: related.data ?? [] };
    },
  });
  const onConnected = async (id: string) => {
    for (const key of [
      "estimate-award",
      "os-projects",
      "os-project",
      "os-command-center",
      "os-reports",
      "os-financials",
      "os-opportunity",
    ])
      void client.invalidateQueries({ queryKey: [key] });
    setOpen(false);
    await navigate({ to: "/os/projects/$id", params: { id }, search: { view: "materials" } });
  };
  const award = useMutation({
    mutationFn: async () => {
      const result = await supabase.rpc("award_estimate_project", {
        _version_id: version.id,
      });
      if (result.error) throw result.error;
      return result.data;
    },
    onSuccess: onConnected,
  });
  if (error)
    return (
      <div role="alert" className="text-sm text-destructive">
        Could not load the project link.{" "}
        <OsButton variant="ghost" onClick={() => void refetch()}>
          Retry
        </OsButton>
      </div>
    );
  if (data?.budget)
    return (
      <OsActionLink to="/os/projects/$id" params={{ id: data.budget.project_id }}>
        Open awarded project
      </OsActionLink>
    );
  if (!estimateWrite || !projectWrite || version.status !== "ACCEPTED") return null;
  const target = data?.projects.find((p) => p.id === projectId);
  return (
    <>
      <OsActionButton
        action="add"
        variant="primary"
        disabled={isLoading}
        onClick={() => {
          setProjectId(data?.projects[0]?.id ?? "");
          setConnecting(false);
          award.reset();
          setOpen(true);
        }}
      >
        Create project budget
      </OsActionButton>
      {open ? (
        <OsDialog
          title="Connect accepted project budget"
          onClose={() => {
            if (!award.isPending && !connecting) setOpen(false);
          }}
        >
          <div className="space-y-5">
            <p className="text-sm text-muted-foreground">
              Version {version.version_number} becomes the permanent original budget. Included
              scopes and material quantities, including waste and items supplied by others, carry
              into the project.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <OsField label="Original contract" value={money(Number(version.selling_price))} />
              <OsField label="Original cost budget" value={money(Number(version.projected_cost))} />
            </div>
            {data?.projects.length ? (
              <>
                <OsSelect
                  label="Related project"
                  value={projectId}
                  disabled={connecting}
                  onChange={(e) => setProjectId(e.target.value)}
                >
                  {data.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.project_code} · {p.name}
                      {p.status === "COMPLETE" ? " (Completed)" : ""}
                    </option>
                  ))}
                </OsSelect>
                {target?.status === "COMPLETE" ? (
                  <p className="text-sm text-muted-foreground">
                    This job is complete. Reopen the project before connecting an accepted budget.
                  </p>
                ) : null}
                {projectId ? (
                  <OsActionLink to="/os/projects/$id" params={{ id: projectId }}>
                    Open selected project
                  </OsActionLink>
                ) : null}
                {projectId && target?.status !== "COMPLETE" ? (
                  <ProjectReconciliation
                    key={`${version.id}-${projectId}`}
                    versionId={version.id}
                    projectId={projectId}
                    onPendingChange={setConnecting}
                    onConnected={onConnected}
                  />
                ) : null}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                A new project will start in Preconstruction. Material allocation starts at zero.
              </p>
            )}
            {award.error ? (
              <p role="alert" className="text-sm text-destructive">
                {award.error.message}
              </p>
            ) : null}
            <OsActions>
              {!data?.projects.length ? (
                <OsButton disabled={award.isPending} onClick={() => award.mutate()}>
                  {award.isPending ? "Creating project budget…" : "Confirm project budget"}
                </OsButton>
              ) : null}
              <OsButton
                variant="ghost"
                disabled={award.isPending || connecting}
                onClick={() => setOpen(false)}
              >
                Cancel
              </OsButton>
            </OsActions>
          </div>
        </OsDialog>
      ) : null}
    </>
  );
}
