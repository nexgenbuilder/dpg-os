import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import {
  Bell,
  Bot,
  CalendarCheck,
  HardHat,
  LogOut,
  Menu,
  Search,
  Target,
  X,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { canSee, navGroups, ROLE_LABELS } from "@/lib/os-nav";
import { initials, useOsSession } from "@/lib/os-session";
import { cn } from "@/lib/utils";

type SearchHit = { group: string; label: string; sub: string; to: string };

function useNotifications(userId: string | undefined) {
  return useQuery({
    queryKey: ["os-notifications", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data } = await supabase
        .from("notifications")
        .select("id, title, body, is_read, created_at")
        .order("created_at", { ascending: false })
        .limit(12);
      return data ?? [];
    },
  });
}

function useGlobalSearch(term: string) {
  return useQuery<SearchHit[]>({
    queryKey: ["os-search", term],
    enabled: term.trim().length >= 2,
    queryFn: async () => {
      const q = `%${term.trim()}%`;
      const [leads, contacts, companies, opportunities, projects, tasks, invoices, posts] =
        await Promise.all([
          supabase.from("leads").select("id, lead_code, first_name, last_name, city").or(`first_name.ilike.${q},last_name.ilike.${q},lead_code.ilike.${q}`).limit(4),
          supabase.from("contacts").select("id, first_name, last_name, city").or(`first_name.ilike.${q},last_name.ilike.${q}`).limit(4),
          supabase.from("companies").select("id, name, company_type").ilike("name", q).limit(4),
          supabase.from("opportunities").select("id, opportunity_code, name, stage").or(`name.ilike.${q},opportunity_code.ilike.${q}`).limit(4),
          supabase.from("projects").select("id, project_code, name, status").or(`name.ilike.${q},project_code.ilike.${q}`).limit(4),
          supabase.from("tasks").select("id, title, task_type").ilike("title", q).limit(4),
          supabase.from("invoices").select("id, invoice_number, status").ilike("invoice_number", q).limit(4),
          supabase.from("blog_posts").select("id, title, status").ilike("title", q).limit(4),
        ]);

      const hits: SearchHit[] = [];
      (leads.data ?? []).forEach((r) => hits.push({ group: "Leads", label: `${r.first_name} ${r.last_name}`, sub: `${r.lead_code} · ${r.city ?? ""}`, to: "/os/leads" }));
      (contacts.data ?? []).forEach((r) => hits.push({ group: "Contacts", label: `${r.first_name} ${r.last_name}`, sub: r.city ?? "Contact", to: "/os/contacts" }));
      (companies.data ?? []).forEach((r) => hits.push({ group: "Companies", label: r.name, sub: r.company_type, to: "/os/companies" }));
      (opportunities.data ?? []).forEach((r) => hits.push({ group: "Opportunities", label: r.name, sub: `${r.opportunity_code} · ${r.stage}`, to: "/os/opportunities" }));
      (projects.data ?? []).forEach((r) => hits.push({ group: "Projects", label: r.name, sub: `${r.project_code} · ${r.status}`, to: "/os/projects" }));
      (tasks.data ?? []).forEach((r) => hits.push({ group: "Tasks", label: r.title, sub: r.task_type, to: "/os/tasks" }));
      (invoices.data ?? []).forEach((r) => hits.push({ group: "Invoices", label: r.invoice_number, sub: r.status, to: "/os/financials" }));
      (posts.data ?? []).forEach((r) => hits.push({ group: "Blog", label: r.title, sub: r.status, to: "/os/blog" }));
      return hits;
    },
  });
}

export function OsShell({ children }: { children: ReactNode }) {
  const { data: session } = useOsSession();
  const roles = session?.roles ?? [];
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const { data: notifications = [] } = useNotifications(session?.userId);
  const unread = notifications.filter((n) => !n.is_read).length;
  const { data: hits = [], isFetching } = useGlobalSearch(term);

  useEffect(() => {
    setMobileNavOpen(false);
    setSearchOpen(false);
    setNotificationsOpen(false);
  }, [pathname]);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-[var(--os-border)] px-5 py-5">
        <div className="h-7 w-1.5 rounded-sm bg-accent" />
        <div>
          <p className="display text-sm leading-none tracking-wide text-foreground">DPG OS</p>
          <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            Operating System
          </p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => {
          const items = group.items.filter((item) => canSee(item, roles));
          if (items.length === 0) return null;
          return (
            <div key={group.title} className="mb-5">
              <p className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                {group.title}
              </p>
              <ul className="space-y-0.5">
                {items.map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      activeOptions={{ exact: item.to === "/os" }}
                      activeProps={{ "data-active": "true" }}
                      className={cn(
                        "group flex items-center gap-3 rounded-sm px-2.5 py-2 text-sm text-muted-foreground transition-colors",
                        "hover:bg-[var(--os-surface)] hover:text-foreground",
                        "data-[active=true]:bg-[var(--os-surface)] data-[active=true]:text-foreground",
                      )}
                    >
                      <item.icon className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-data-[active=true]:text-accent" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-[var(--os-border)] p-3">
        <div className="flex items-center gap-3 rounded-sm bg-[var(--os-surface)] px-3 py-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-sm bg-accent text-[11px] font-bold text-accent-foreground">
            {initials(session?.fullName ?? "DPG")}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-foreground">{session?.fullName}</p>
            <p className="truncate text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              {session ? ROLE_LABELS[session.primaryRole] : ""}
            </p>
          </div>
          <button
            onClick={signOut}
            aria-label="Sign out"
            className="rounded-sm p-1.5 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="os-root min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 border-r border-[var(--os-border)] bg-[var(--os-panel)] lg:block">
        {sidebar}
      </aside>

      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="Close navigation"
            className="absolute inset-0 bg-black/70"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-72 border-r border-[var(--os-border)] bg-[var(--os-panel)]">
            {sidebar}
          </div>
        </div>
      ) : null}

      <div className="lg:pl-60">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-[var(--os-border)] bg-[var(--os-panel)]/95 px-4 backdrop-blur">
          <button
            className="rounded-sm p-2 text-muted-foreground hover:text-foreground lg:hidden"
            aria-label="Open navigation"
            onClick={() => setMobileNavOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </button>

          <button
            onClick={() => setSearchOpen(true)}
            className="flex h-9 flex-1 items-center gap-2 rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-left text-sm text-muted-foreground transition-colors hover:border-accent/50 sm:max-w-md"
          >
            <Search className="h-4 w-4" />
            <span className="truncate">Search records…</span>
          </button>

          <div className="flex-1" />

          <div className="relative">
            <button
              onClick={() => setNotificationsOpen((v) => !v)}
              aria-label="Notifications"
              className="relative rounded-sm p-2 text-muted-foreground transition-colors hover:text-foreground"
            >
              <Bell className="h-5 w-5" />
              {unread > 0 ? (
                <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground">
                  {unread}
                </span>
              ) : null}
            </button>
            {notificationsOpen ? (
              <div className="absolute right-0 top-11 w-80 rounded-sm border border-[var(--os-border)] bg-[var(--os-card)] shadow-xl">
                <p className="border-b border-[var(--os-border)] px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  Notifications
                </p>
                <ul className="max-h-80 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <li className="px-4 py-4 text-sm text-muted-foreground">Nothing new.</li>
                  ) : (
                    notifications.map((n) => (
                      <li key={n.id} className="border-b border-[var(--os-border)] px-4 py-3 last:border-0">
                        <p className="flex items-center gap-2 text-sm text-foreground">
                          {!n.is_read ? <span className="h-1.5 w-1.5 rounded-full bg-accent" /> : null}
                          {n.title}
                        </p>
                        {n.body ? <p className="mt-1 text-xs text-muted-foreground">{n.body}</p> : null}
                      </li>
                    ))
                  )}
                </ul>
                <Link
                  to="/os/notifications"
                  className="block border-t border-[var(--os-border)] px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-accent"
                >
                  View all notifications
                </Link>
              </div>
            ) : null}
          </div>
        </header>

        <main className="px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-12">{children}</main>
      </div>

      {searchOpen ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-24">
          <button aria-label="Close search" className="absolute inset-0 bg-black/70" onClick={() => setSearchOpen(false)} />
          <div className="relative w-full max-w-xl rounded-sm border border-[var(--os-border)] bg-[var(--os-card)] shadow-2xl">
            <div className="flex items-center gap-3 border-b border-[var(--os-border)] px-4">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                autoFocus
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="Search contacts, leads, projects, invoices…"
                className="h-12 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
              />
              <button aria-label="Close" onClick={() => setSearchOpen(false)}>
                <X className="h-4 w-4 text-muted-foreground" />
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto p-2">
              {term.trim().length < 2 ? (
                <p className="px-3 py-4 text-sm text-muted-foreground">Type at least two characters.</p>
              ) : isFetching ? (
                <p className="px-3 py-4 text-sm text-muted-foreground">Searching…</p>
              ) : hits.length === 0 ? (
                <p className="px-3 py-4 text-sm text-muted-foreground">No matches.</p>
              ) : (
                hits.map((hit, i) => (
                  <Link
                    key={`${hit.group}-${i}`}
                    to={hit.to}
                    onClick={() => setSearchOpen(false)}
                    className="flex items-center justify-between gap-3 rounded-sm px-3 py-2.5 hover:bg-[var(--os-surface)]"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-foreground">{hit.label}</span>
                      <span className="block truncate text-xs text-muted-foreground">{hit.sub}</span>
                    </span>
                    <span className="shrink-0 text-[10px] uppercase tracking-[0.14em] text-accent">{hit.group}</span>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[var(--os-border)] bg-[var(--os-panel)] lg:hidden">
        {[
          { label: "My Day", to: "/os", icon: CalendarCheck },
          { label: "Leads", to: "/os/leads", icon: Target },
          { label: "Projects", to: "/os/projects", icon: HardHat },
          { label: "Tasks", to: "/os/tasks", icon: CalendarCheck },
          { label: "Ask", to: "/os/ask", icon: Bot },
        ].map((item) => (
          <Link
            key={item.label}
            to={item.to}
            activeOptions={{ exact: item.to === "/os" }}
            activeProps={{ "data-active": "true" }}
            className="flex flex-col items-center gap-1 py-2.5 text-[10px] uppercase tracking-[0.1em] text-muted-foreground data-[active=true]:text-accent"
          >
            <item.icon className="h-4 w-4" />
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
