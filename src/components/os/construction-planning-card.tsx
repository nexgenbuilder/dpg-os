import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCanWrite } from "@/lib/os-permissions";
import { previewProjectTarget, findTradeCandidates } from "@/lib/construction-planning-data";
import { constructionDate } from "@/lib/construction-brief";
import { OsCard, OsSectionTitle, OsField } from "./os-ui";
import { OsButton, OsInput } from "./os-form";

export function ConstructionPlanningCard({projectId,currentTarget}:{projectId:string;currentTarget:string|null}){
  const permission=useCanWrite("projects");
  const [target,setTarget]=useState(currentTarget??"");
  const [trade,setTrade]=useState("");
  const [needed,setNeeded]=useState(constructionDate(new Date()));
  const schedule=useMutation({mutationFn:(date:string)=>previewProjectTarget(supabase,projectId,date)});
  const candidates=useMutation({mutationFn:({name,date}:{name:string;date:string})=>findTradeCandidates(supabase,name,date)});
  if(permission.data!==true)return null;
  return <div className="mb-5 grid gap-4 lg:grid-cols-2">
    <OsCard>
      <OsSectionTitle>Review a proposed completion date</OsSectionTitle>
      <p className="mb-3 text-sm text-muted-foreground">Check open work against a proposed date before editing the project. Nothing is rescheduled here.</p>
      <form className="space-y-3" onSubmit={e=>{e.preventDefault();schedule.mutate(target);}}>
        <OsInput label="Proposed completion" type="date" required value={target} disabled={schedule.isPending} onChange={e=>{setTarget(e.target.value);schedule.reset();}}/>
        <OsButton type="submit" disabled={!target||schedule.isPending}>{schedule.isPending?"Reviewing…":"Review schedule"}</OsButton>
      </form>
      {schedule.error&&<p role="alert" className="mt-3 text-sm text-destructive">{schedule.error.message}</p>}
      {schedule.data&&<div className="mt-4 space-y-3 text-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <OsField label="Recorded target" value={schedule.data.currentTarget??"Not recorded"}/>
          <OsField label="Proposed target" value={schedule.data.proposedTarget}/>
          <OsField label="Tasks beyond target" value={String(schedule.data.tasksBeyondTarget)}/>
          <OsField label="Milestones beyond target" value={String(schedule.data.milestonesBeyondTarget)}/>
        </div>
        <p>{schedule.data.undatedTasks} undated tasks · {schedule.data.undatedMilestones} undated milestones</p>
        {schedule.data.taskExamples.map(t=><p key={t.id}>{t.title} · {t.dueDate}</p>)}
        {schedule.data.milestoneExamples.map(m=><p key={m.id}>{m.name} · {m.dueDate}</p>)}
        {schedule.data.truncated&&<p className="text-xs text-muted-foreground">Additional conflicting records are included in the counts.</p>}
        <p className="text-xs text-muted-foreground">No date saved. Review conflicts, then use Edit project to update the target. This is not a critical-path forecast.</p>
      </div>}
    </OsCard>
    <OsCard>
      <OsSectionTitle>Subcontractor coordination</OsSectionTitle>
      <p className="mb-3 text-sm text-muted-foreground">Review active catalog candidates for the work date. Availability and credentials still require confirmation.</p>
      <form className="space-y-3" onSubmit={e=>{e.preventDefault();candidates.mutate({name:trade,date:needed});}}>
        <OsInput label="Trade or company name" value={trade} required disabled={candidates.isPending} onChange={e=>{setTrade(e.target.value);candidates.reset();}}/>
        <OsInput label="Needed date" type="date" value={needed} required disabled={candidates.isPending} onChange={e=>{setNeeded(e.target.value);candidates.reset();}}/>
        <OsButton type="submit" disabled={!trade.trim()||!needed||candidates.isPending}>{candidates.isPending?"Reviewing…":"Find candidates"}</OsButton>
      </form>
      {candidates.error&&<p role="alert" className="mt-3 text-sm text-destructive">{candidates.error.message}</p>}
      {candidates.data&&<div className="mt-4 space-y-3">
        <p className="text-sm">{candidates.data.matchingRecords} active catalog matches</p>
        {candidates.data.candidates.map(c=><div key={c.id} className="rounded-lg border p-3 text-sm"><p className="font-medium">{c.name}</p><p className="text-xs text-muted-foreground">{c.trades.join(", ")} · {c.serviceArea??"Service area not recorded"}</p><p className="mt-2 text-xs">{c.reviewFlags.length?c.reviewFlags.join(" · "):"Recorded expiration dates cover the requested date; verify independently."}</p></div>)}
        {candidates.data.truncated&&<p className="text-xs text-muted-foreground">Showing first 25 matches.</p>}
        <p className="text-xs text-muted-foreground">No booking, assignment or contact was made.</p>
      </div>}
    </OsCard>
  </div>;
}
