import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { loadConstructionPortfolio } from "@/lib/construction-brief-data";
import { OsCard, OsSectionTitle, OsField, labelize } from "./os-ui";
import { OsActionButton } from "./os-actions";

export function ConstructionPortfolioCard(){
  const q=useQuery({queryKey:["os-projects","construction-portfolio"],queryFn:()=>loadConstructionPortfolio(supabase)});
  const b=q.data;
  return <OsCard className="mb-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <OsSectionTitle>Construction command center</OsSectionTitle>
      <OsActionButton action="open" onClick={()=>void q.refetch()}>Refresh briefing</OsActionButton>
    </div>
    {q.isLoading?<p className="text-sm text-muted-foreground">Reviewing field records…</p>:q.error?<p role="alert" className="text-sm text-destructive">Construction briefing could not be loaded. Retry or verify project tracking schema and permissions.</p>:b?<div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <OsField label="Live projects" value={String(b.projectCount)}/>
        <OsField label="Recorded targets passed" value={String(b.passedTargets)}/>
        <OsField label="Overdue work" value={String(b.overdueTasks+b.overdueMilestones)}/>
        <OsField label="DPG allocation gaps" value={String(b.dpgMaterialShortages)}/>
      </div>
      <p className="text-xs text-muted-foreground">{b.projectsWithFlags} projects with recorded exceptions · {b.pendingChanges} pending change orders</p>
      {b.projectCount===0?<p className="text-sm text-muted-foreground">No live projects recorded.</p>:<div className="space-y-2">
        {b.projects.filter(p=>p.flags.length).map(({project,flags,overdueTasks,overdueMilestones,dpgMaterialShortages})=><div key={project.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
          <div className="min-w-0"><Link to="/os/projects/$id" params={{id:project.id}} className="font-medium hover:text-accent">{project.name}</Link><p className="text-xs text-muted-foreground">{project.project_code} · {labelize(project.status)} · {project.progress}% recorded progress</p>
          <p className="mt-1 break-words text-xs">{flags.map(labelize).join(" · ")}</p></div>
          <p className="text-xs text-muted-foreground">{overdueTasks} overdue tasks · {overdueMilestones} milestones overdue · {dpgMaterialShortages} DPG allocation gaps</p>
        </div>)}
        {b.projectsWithFlags===0?<p className="text-sm text-muted-foreground">No exceptions detected in saved records.</p>:null}
        {b.truncated?<p className="text-xs text-muted-foreground">Showing exceptions among the first 30 ranked projects; counts include all reviewed projects.</p>:null}
      </div>}
      <p className="text-xs text-muted-foreground">Saved records only. No confirmed deliveries or critical-path forecast.</p>
    </div>:null}
  </OsCard>;
}
