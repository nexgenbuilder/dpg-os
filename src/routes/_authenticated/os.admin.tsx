import { ProposalBrandingSettings } from "@/components/os/proposal-branding-settings";
import { AiUsageCard } from "@/components/os/ai-usage-card";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { ROLE_LABELS, type AppRole } from "@/lib/os-nav";
import { useOsSession } from "@/lib/os-session";
import {
  OsCard,
  OsEmpty,
  OsPageHeader,
  OsPill,
  OsSectionTitle,
  OsTabs,
  labelize,
  shortDate,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/admin")({
  head: () => ({ meta: [{ title: "Admin — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: AdminPage,
});

const ROLES = Object.keys(ROLE_LABELS) as AppRole[];

const SETTING_GROUPS: { key: string; label: string }[] = [
  { key: "lead_source", label: "Lead sources" },
  { key: "expense_category", label: "Expense categories" },
  { key: "task_type", label: "Task types" },
  { key: "file_category", label: "File categories" },
];

const INTEGRATIONS = [
  {
    name: "DPG public website",
    detail: "Lead intake and published blog content",
    status: "Connected",
  },
  {
    name: "Email provider",
    detail: "Sending customer email from DPG OS",
    status: "Not configured",
  },
  { name: "SMS provider", detail: "Text messages and confirmations", status: "Not configured" },
  { name: "Calendar", detail: "Meetings and site visits", status: "Not configured" },
  {
    name: "Accounting software",
    detail: "Export of invoices and payments",
    status: "Not configured",
  },
  { name: "Cloud file storage", detail: "Plans, contracts and photos", status: "Not configured" },
  { name: "AI provider", detail: "Summaries, drafting and Ask DPG", status: "Not configured" },
  {
    name: "Visualization tools",
    detail: "Renderings and concept versions",
    status: "Not configured",
  },
];

function useAdminData() {
  return useQuery({
    queryKey: ["os-admin"],
    queryFn: async () => {
      const [profiles, roles, settings, audit] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, email, title, is_active, last_login_at")
          .order("full_name"),
        supabase.from("user_roles").select("user_id, role"),
        supabase
          .from("settings_options")
          .select("id, group_key, value, label, is_active, sort_order")
          .order("sort_order"),
        supabase
          .from("audit_events")
          .select(
            "id, actor_name, action, record_type, record_label, previous_value, new_value, created_at",
          )
          .order("created_at", { ascending: false })
          .limit(50),
      ]);
      return {
        profiles: profiles.data ?? [],
        roles: roles.data ?? [],
        settings: settings.data ?? [],
        audit: audit.data ?? [],
      };
    },
  });
}

function AdminPage() {
  const { data: session } = useOsSession();
  const isAdmin = (session?.roles ?? []).includes("owner_admin");
  const [tab, setTab] = useState("users");
  const { data, isLoading } = useAdminData();
  const queryClient = useQueryClient();
  const [newOption, setNewOption] = useState<Record<string, string>>({});

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["os-admin"] });

  const setRole = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: AppRole }) => {
      await supabase.from("user_roles").delete().eq("user_id", userId);
      const { error } = await supabase.from("user_roles").insert({ user_id: userId, role });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const toggleActive = useMutation({
    mutationFn: async ({ userId, isActive }: { userId: string; isActive: boolean }) => {
      const { error } = await supabase
        .from("profiles")
        .update({ is_active: isActive })
        .eq("id", userId);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const toggleOption = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const { error } = await supabase
        .from("settings_options")
        .update({ is_active: isActive })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const addOption = useMutation({
    mutationFn: async ({ group, label }: { group: string; label: string }) => {
      const { error } = await supabase.from("settings_options").insert({
        group_key: group,
        value: label.trim().toUpperCase().replace(/\s+/g, "_"),
        label: label.trim(),
        sort_order: 99,
      });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  if (!isAdmin) {
    return (
      <>
        <OsPageHeader eyebrow="Administration" title="ADMIN" />
        <OsCard>
          <OsEmpty message="Administration is limited to owner and admin accounts." />
        </OsCard>
      </>
    );
  }

  const rolesFor = (userId: string) =>
    (data?.roles ?? []).filter((r) => r.user_id === userId).map((r) => r.role as AppRole);

  return (
    <>
      <OsPageHeader
        eyebrow="Administration"
        title="ADMIN PORTAL"
        subtitle="People, permissions, configuration, integrations and the audit trail."
      />

      <OsTabs
        tabs={[
          { id: "users", label: "Users & roles" },
          { id: "configuration", label: "Configuration" },
          { id: "integrations", label: "Integrations" },
          { id: "audit", label: "Audit log" },
          { id: "company", label: "Company" },
        ]}
        active={tab}
        onChange={setTab}
      />

      {isLoading || !data ? (
        <OsCard>
          <OsEmpty message="Loading…" />
        </OsCard>
      ) : tab === "users" ? (
        <OsCard className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Last login</th>
                  <th className="px-5 py-3 text-right">Access</th>
                </tr>
              </thead>
              <tbody>
                {data.profiles.map((p) => {
                  const userRoles = rolesFor(p.id);
                  return (
                    <tr key={p.id} className="border-t border-[var(--os-border)]">
                      <td className="px-5 py-3 text-foreground">
                        {p.full_name}
                        {p.title ? (
                          <span className="block text-xs text-muted-foreground">{p.title}</span>
                        ) : null}
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">{p.email}</td>
                      <td className="px-5 py-3">
                        <select
                          value={userRoles[0] ?? ""}
                          onChange={(e) =>
                            setRole.mutate({ userId: p.id, role: e.target.value as AppRole })
                          }
                          className="rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-2 py-1.5 text-xs text-foreground"
                        >
                          <option value="">No role</option>
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-5 py-3">
                        <OsPill
                          label={p.is_active ? "Active" : "Deactivated"}
                          tone={p.is_active ? "good" : "warn"}
                        />
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">
                        {shortDate(p.last_login_at)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          onClick={() =>
                            toggleActive.mutate({ userId: p.id, isActive: !p.is_active })
                          }
                          className="rounded-sm border border-[var(--os-border)] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground transition-colors hover:border-accent hover:text-accent"
                        >
                          {p.is_active ? "Deactivate" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t border-[var(--os-border)] px-5 py-3 text-xs text-muted-foreground">
            New accounts are created through the sign-in screen, then given a role here.
          </p>
        </OsCard>
      ) : tab === "configuration" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {SETTING_GROUPS.map((group) => {
            const options = data.settings.filter((s) => s.group_key === group.key);
            return (
              <OsCard key={group.key}>
                <OsSectionTitle>{group.label}</OsSectionTitle>
                {options.length === 0 ? (
                  <OsEmpty message="No options yet." />
                ) : (
                  <ul className="space-y-1.5">
                    {options.map((o) => (
                      <li key={o.id} className="flex items-center justify-between gap-3">
                        <span
                          className={
                            o.is_active
                              ? "text-sm text-foreground"
                              : "text-sm text-muted-foreground line-through"
                          }
                        >
                          {o.label}
                        </span>
                        <button
                          onClick={() => toggleOption.mutate({ id: o.id, isActive: !o.is_active })}
                          className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground hover:text-accent"
                        >
                          {o.is_active ? "Disable" : "Enable"}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <form
                  className="mt-4 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const label = newOption[group.key]?.trim();
                    if (!label) return;
                    addOption.mutate({ group: group.key, label });
                    setNewOption((prev) => ({ ...prev, [group.key]: "" }));
                  }}
                >
                  <input
                    value={newOption[group.key] ?? ""}
                    onChange={(e) =>
                      setNewOption((prev) => ({ ...prev, [group.key]: e.target.value }))
                    }
                    placeholder={`Add ${group.label.toLowerCase().replace(/s$/, "")}`}
                    className="h-9 flex-1 rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-accent"
                  />
                  <button
                    type="submit"
                    className="rounded-sm border border-accent px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-accent transition-colors hover:bg-accent hover:text-accent-foreground"
                  >
                    Add
                  </button>
                </form>
              </OsCard>
            );
          })}
        </div>
      ) : tab === "integrations" ? (
        <OsCard>
          <OsSectionTitle>Connections</OsSectionTitle>
          <ul className="divide-y divide-[var(--os-border)]">
            {INTEGRATIONS.map((i) => (
              <li key={i.name} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="text-sm text-foreground">{i.name}</p>
                  <p className="text-xs text-muted-foreground">{i.detail}</p>
                </div>
                <OsPill label={i.status} tone={i.status === "Connected" ? "good" : "muted"} />
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted-foreground">
            Nothing is sent or synced until a connection is configured. DPG OS never reports success
            for a service that is not connected.
          </p>
        </OsCard>
      ) : tab === "audit" ? (
        <OsCard className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  <th className="px-5 py-3">When</th>
                  <th className="px-5 py-3">Who</th>
                  <th className="px-5 py-3">Action</th>
                  <th className="px-5 py-3">Record</th>
                  <th className="px-5 py-3">Change</th>
                </tr>
              </thead>
              <tbody>
                {data.audit.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <OsEmpty message="No audit events recorded yet." />
                    </td>
                  </tr>
                ) : (
                  data.audit.map((a) => (
                    <tr key={a.id} className="border-t border-[var(--os-border)]">
                      <td className="px-5 py-3 text-muted-foreground">{shortDate(a.created_at)}</td>
                      <td className="px-5 py-3 text-foreground">{a.actor_name ?? "System"}</td>
                      <td className="px-5 py-3 text-muted-foreground">{labelize(a.action)}</td>
                      <td className="px-5 py-3 text-foreground">
                        {a.record_label ?? "—"}
                        <span className="block text-xs text-muted-foreground">
                          {labelize(a.record_type)}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-xs text-muted-foreground">
                        {a.previous_value ? `${a.previous_value} → ` : ""}
                        {a.new_value ?? "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </OsCard>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <ProposalBrandingSettings />
          <AiUsageCard />
          <OsCard>
            <OsSectionTitle>Company</OsSectionTitle>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                  Business
                </dt>
                <dd className="text-foreground">DPG Outdoor Living</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                  Service area
                </dt>
                <dd className="text-foreground">San Francisco Bay Area</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                  Operating system
                </dt>
                <dd className="text-foreground">DPG OS 1.0</dd>
              </div>
            </dl>
          </OsCard>
          <OsCard>
            <OsSectionTitle>Numbering</OsSectionTitle>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>Leads use the LD- prefix.</li>
              <li>Opportunities use the OP- prefix.</li>
              <li>Projects use the PR- prefix.</li>
              <li>Invoices use the INV- prefix and payments use PAY-.</li>
            </ul>
          </OsCard>
        </div>
      )}
    </>
  );
}
