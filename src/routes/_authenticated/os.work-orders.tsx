import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ClipboardList, PackageCheck, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/_authenticated/os/work-orders")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Work Orders & Material Lists — DPG OS" },
      { name: "description", content: "Manage sold-job work orders, material lists, client walkthrough sign-off, and vendor handoff." },
      { property: "og:title", content: "Work Orders & Material Lists — DPG OS" },
      { property: "og:description", content: "Work orders and material lists for DPG Outdoor Living projects." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WorkOrdersPage,
});

const STAGES = [
  { value: "draft", label: "Draft" },
  { value: "ready_for_walkthrough", label: "Ready for walkthrough" },
  { value: "client_signed", label: "Client signed" },
  { value: "sent_to_vendor", label: "Sent to vendor" },
  { value: "assigned_to_coordinator", label: "Assigned to coordinator" },
] as const;

function WorkOrdersPage() {
  const qc = useQueryClient();
  const [woTitle, setWoTitle] = useState("");
  const [woScope, setWoScope] = useState("");
  const [mlTitle, setMlTitle] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [selectedAssigneeId, setSelectedAssigneeId] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: projects = [] } = useQuery({
    queryKey: ["wo-projects"],
    queryFn: async () => (await supabase.from("projects").select("id, name").order("name")).data ?? [],
  });
  const { data: team = [] } = useQuery({
    queryKey: ["wo-team"],
    queryFn: async () => (await supabase.from("profiles").select("id, full_name").order("full_name")).data ?? [],
  });
  const { data: workOrders = [] } = useQuery({
    queryKey: ["work-orders"],
    queryFn: async () => (await supabase.from("work_orders").select("*").order("created_at", { ascending: false })).data ?? [],
  });
  const { data: materialLists = [] } = useQuery({
    queryKey: ["material-lists"],
    queryFn: async () => (await supabase.from("material_lists").select("*").order("created_at", { ascending: false })).data ?? [],
  });

  const nameOf = (id: string | null) => team.find((t) => t.id === id)?.full_name ?? "Unassigned";
  const projectOf = (id: string | null) => projects.find((p) => p.id === id)?.name ?? "No project";

  async function createWorkOrder() {
    if (!woTitle.trim()) { toast.error("Enter a work order title."); return; }
    setSaving(true);
    const { error } = await supabase.from("work_orders").insert({
      work_order_number: `WO-${Date.now().toString().slice(-5)}`,
      title: woTitle.trim(),
      scope_summary: woScope.trim(),
      project_id: selectedProjectId || null,
      assigned_to: selectedAssigneeId || null,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    setWoTitle("");
    setWoScope("");
    await qc.invalidateQueries({ queryKey: ["work-orders"] });
    toast.success("Work order created.");
  }

  async function createMaterialList() {
    if (!mlTitle.trim()) { toast.error("Enter a material list title."); return; }
    setSaving(true);
    const { error } = await supabase.from("material_lists").insert({
      title: mlTitle.trim(),
      project_id: selectedProjectId || null,
      assigned_to: selectedAssigneeId || null,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    setMlTitle("");
    await qc.invalidateQueries({ queryKey: ["material-lists"] });
    toast.success("Material list created.");
  }

  async function advanceStage(id: string, stage: string) {
    const updates =
      stage === "client_signed"
        ? { stage, client_signed_at: new Date().toISOString() }
        : { stage };
    const { error } = await supabase.from("material_lists").update(updates).eq("id", id);
    if (error) { toast.error(error.message); return; }
    await qc.invalidateQueries({ queryKey: ["material-lists"] });
    toast.success("Material list stage updated.");
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Work Orders & Material Lists</h1>
        <p className="text-sm text-muted-foreground">
          Turn sold jobs into field work orders and walkthrough-ready material lists for sales reps, supervisors, and vendors.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2">
        <select
          className="h-9 rounded-md border bg-background px-3 text-sm"
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
        >
          <option value="">Select project (optional)</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <select
          className="h-9 rounded-md border bg-background px-3 text-sm"
          value={selectedAssigneeId}
          onChange={(e) => setSelectedAssigneeId(e.target.value)}
        >
          <option value="">Assign to team member (optional)</option>
          {team.map((t) => (
            <option key={t.id} value={t.id}>{t.full_name}</option>
          ))}
        </select>
      </div>

      <Tabs defaultValue="work-orders">
        <TabsList>
          <TabsTrigger value="work-orders">
            <ClipboardList className="mr-1.5 h-4 w-4" /> Work Orders ({workOrders.length})
          </TabsTrigger>
          <TabsTrigger value="material-lists">
            <PackageCheck className="mr-1.5 h-4 w-4" /> Material Lists ({materialLists.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="work-orders" className="space-y-4 pt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">New work order</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 sm:flex-row">
              <Input placeholder="Work order title" value={woTitle} onChange={(e) => setWoTitle(e.target.value)} />
              <Input placeholder="Scope summary" value={woScope} onChange={(e) => setWoScope(e.target.value)} />
              <Button disabled={saving} onClick={() => void createWorkOrder()}>
                <Plus className="mr-1.5 h-4 w-4" /> Create
              </Button>
            </CardContent>
          </Card>

          <div className="grid gap-3 md:grid-cols-2">
            {workOrders.map((wo) => (
              <Card key={wo.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">{wo.work_order_number} · {wo.title}</CardTitle>
                    <Badge variant="secondary">{wo.status}</Badge>
                  </div>
                  <CardDescription>{projectOf(wo.project_id)} · Assigned to {nameOf(wo.assigned_to)}</CardDescription>
                </CardHeader>
                {wo.scope_summary && <CardContent className="text-sm text-muted-foreground">{wo.scope_summary}</CardContent>}
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="material-lists" className="space-y-4 pt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">New material list</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 sm:flex-row">
              <Input placeholder="Material list title" value={mlTitle} onChange={(e) => setMlTitle(e.target.value)} />
              <Button disabled={saving} onClick={() => void createMaterialList()}>
                <Plus className="mr-1.5 h-4 w-4" /> Create
              </Button>
            </CardContent>
          </Card>

          <div className="grid gap-3 md:grid-cols-2">
            {materialLists.map((ml) => (
              <Card key={ml.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">{ml.title}</CardTitle>
                    <Badge>{STAGES.find((s) => s.value === ml.stage)?.label ?? ml.stage}</Badge>
                  </div>
                  <CardDescription>{projectOf(ml.project_id)} · Owner: {nameOf(ml.assigned_to)}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-1.5">
                  {STAGES.map((s) => (
                    <Button
                      key={s.value}
                      size="sm"
                      variant={ml.stage === s.value ? "default" : "outline"}
                      onClick={() => void advanceStage(ml.id, s.value)}
                    >
                      {s.label}
                    </Button>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}