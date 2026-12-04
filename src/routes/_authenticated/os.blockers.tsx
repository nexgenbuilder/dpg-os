import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/os/blockers")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Project Blockers — DPG OS" },
      { name: "description", content: "Track what is holding up projects, who is responsible, and how long it has been waiting." },
      { property: "og:title", content: "Project Blockers — DPG OS" },
      { property: "og:description", content: "Company-wide project blockers and accountability board." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BlockersPage,
});

function BlockersPage() {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [waitingOn, setWaitingOn] = useState("");
  const [projectId, setProjectId] = useState("");
  const [responsibleId, setResponsibleId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: projects = [] } = useQuery({
    queryKey: ["blocker-projects"],
    queryFn: async () => (await supabase.from("projects").select("id, name").order("name")).data ?? [],
  });
  const { data: team = [] } = useQuery({
    queryKey: ["blocker-team"],
    queryFn: async () => (await supabase.from("profiles").select("id, full_name").order("full_name")).data ?? [],
  });
  const { data: blockers = [] } = useQuery({
    queryKey: ["blockers"],
    queryFn: async () => (await supabase.from("blockers").select("*").order("created_at", { ascending: false })).data ?? [],
  });

  const nameOf = (id: string | null) => team.find((t) => t.id === id)?.full_name ?? "Unassigned";
  const projectOf = (id: string | null) => projects.find((p) => p.id === id)?.name ?? "Company-wide";

  async function addBlocker() {
    if (!title.trim()) { toast.error("Describe what is holding up progress."); return; }
    setSaving(true);
    const { error } = await supabase.from("blockers").insert({
      title: title.trim(),
      waiting_on: waitingOn.trim(),
      project_id: projectId || null,
      responsible_user_id: responsibleId || null,
      due_date: dueDate || null,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    setTitle("");
    setWaitingOn("");
    setDueDate("");
    await qc.invalidateQueries({ queryKey: ["blockers"] });
    toast.success("Blocker logged.");
  }

  async function resolveBlocker(id: string) {
    const { error } = await supabase
      .from("blockers")
      .update({ status: "resolved", resolved_at: new Date().toISOString() })
      .eq("id", id);
    if (error) { toast.error(error.message); return; }
    await qc.invalidateQueries({ queryKey: ["blockers"] });
    toast.success("Blocker marked resolved.");
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Project Blockers & Accountability</h1>
        <p className="text-sm text-muted-foreground">
          See what is holding up progress across every job, who owns it, and how long it has been waiting.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Log a blocker</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Input placeholder="What is held up?" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Input placeholder="Waiting on (permit, vendor, client…)" value={waitingOn} onChange={(e) => setWaitingOn(e.target.value)} />
          <select className="h-9 rounded-md border bg-background px-3 text-sm" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Company-wide</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select className="h-9 rounded-md border bg-background px-3 text-sm" value={responsibleId} onChange={(e) => setResponsibleId(e.target.value)}>
            <option value="">Responsible person</option>
            {team.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
          </select>
          <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          <Button disabled={saving} onClick={() => void addBlocker()}>
            <Plus className="mr-1.5 h-4 w-4" /> Add blocker
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {blockers.length === 0 ? (
          <p className="text-sm text-muted-foreground">No blockers logged.</p>
        ) : (
          blockers.map((b) => {
            const days = Math.max(0, Math.floor((Date.now() - new Date(b.created_at).getTime()) / 86_400_000));
            return (
              <Card key={b.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-3 pb-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <AlertTriangle className="h-4 w-4 text-primary" />
                      {b.title}
                    </CardTitle>
                    <CardDescription>
                      {projectOf(b.project_id)} · Owner: {nameOf(b.responsible_user_id)} · Waiting {days}d
                      {b.waiting_on ? ` · Waiting on: ${b.waiting_on}` : ""}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={b.status === "open" ? "destructive" : "secondary"}>{b.status}</Badge>
                    {b.status === "open" && (
                      <Button size="sm" variant="outline" onClick={() => void resolveBlocker(b.id)}>
                        <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Resolve
                      </Button>
                    )}
                  </div>
                </CardHeader>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}