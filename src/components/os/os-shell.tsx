import { MessageCircle } from "lucide-react";
import { useTeamUnread } from "@/lib/team/use-team-unread";
import { AssistantLauncher } from "./assistant-panel";
import { FirstLoginPasswordModal } from "./first-login-password-modal";
import { PortalTour } from "./portal-tour";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bell,
  ChevronDown,
  Compass,
  Home,
  CalendarCheck,
  HardHat,
  Target,
  LogOut,
  Menu,
  Search,
} from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

import { supabase } from "@/integrations/supabase/client";
import { canSee, navGroups, ROLE_LABELS } from "@/lib/os-nav";
import { initials, useOsSession } from "@/lib/os-session";

type SearchHit = { group: string; label: string; sub: string; to: string; id?: string };

function useNotifications(userId: string | undefined) {
  return useQuery({
    queryKey: ["os-notifications", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("id, title, body, is_read, created_at")
        .order("created_at", { ascending: false })
        .limit(12);
      if (error) throw error;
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
          supabase
            .from("leads")
            .select("id, lead_code, first_name, last_name, city")
            .or(`first_name.ilike.${q},last_name.ilike.${q},lead_code.ilike.${q}`)
            .limit(4),
          supabase
            .from("contacts")
            .select("id, first_name, last_name, city")
            .or(`first_name.ilike.${q},last_name.ilike.${q}`)
            .limit(4),
          supabase.from("companies").select("id, name, company_type").ilike("name", q).limit(4),
          supabase
            .from("opportunities")
            .select("id, opportunity_code, name, stage")
            .or(`name.ilike.${q},opportunity_code.ilike.${q}`)
            .limit(4),
          supabase
            .from("projects")
            .select("id, project_code, name, status")
            .or(`name.ilike.${q},project_code.ilike.${q}`)
            .limit(4),
          supabase.from("tasks").select("id, title, task_type").ilike("title", q).limit(4),
          supabase
            .from("invoices")
            .select("id, invoice_number, status")
            .ilike("invoice_number", q)
            .limit(4),
          supabase.from("blog_posts").select("id, title, status").ilike("title", q).limit(4),
        ]);

      const hits: SearchHit[] = [];
      (leads.data ?? []).forEach((r) =>
        hits.push({
          group: "Leads",
          label: `${r.first_name} ${r.last_name}`,
          sub: `${r.lead_code} · ${r.city ?? ""}`,
          to: "/os/leads",
          id: r.id,
        }),
      );
      (contacts.data ?? []).forEach((r) =>
        hits.push({
          group: "Contacts",
          label: `${r.first_name} ${r.last_name}`,
          sub: r.city ?? "Contact",
          to: "/os/contacts",
        }),
      );
      (companies.data ?? []).forEach((r) =>
        hits.push({ group: "Companies", label: r.name, sub: r.company_type, to: "/os/companies" }),
      );
      (opportunities.data ?? []).forEach((r) =>
        hits.push({
          group: "Opportunities",
          label: r.name,
          sub: `${r.opportunity_code} · ${r.stage}`,
          to: "/os/opportunities",
          id: r.id,
        }),
      );
      (projects.data ?? []).forEach((r) =>
        hits.push({
          group: "Projects",
          label: r.name,
          sub: `${r.project_code} · ${r.status}`,
          to: "/os/projects",
          id: r.id,
        }),
      );
      (tasks.data ?? []).forEach((r) =>
        hits.push({ group: "Tasks", label: r.title, sub: r.task_type, to: "/os/tasks" }),
      );
      (invoices.data ?? []).forEach((r) =>
        hits.push({
          group: "Invoices",
          label: r.invoice_number,
          sub: r.status,
          to: "/os/financials",
        }),
      );
      (posts.data ?? []).forEach((r) =>
        hits.push({ group: "Blog", label: r.title, sub: r.status, to: "/os/blog" }),
      );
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
  const searchButton = useRef<HTMLButtonElement>(null);
  const menuButton = useRef<HTMLButtonElement | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const autoTourChecked = useRef(false);
  const [term, setTerm] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    if (!session || autoTourChecked.current) return;
    if (!session.mustChangePassword && !session.tourCompletedAt) {
      autoTourChecked.current = true;
      setTourOpen(true);
    }
  }, [session]);

  const { data: notifications = [] } = useNotifications(session?.userId);
  const unread = notifications.filter((n) => !n.is_read).length;
  const { data: hits = [], isFetching } = useGlobalSearch(searchOpen ? searchTerm : "");
  const visibleItems = navGroups.flatMap((group) =>
    group.items.filter((item) => canSee(item, roles)),
  );
  const visibleHits = hits.filter((hit) => visibleItems.some((item) => item.to === hit.to));
  const currentPath = pathname.replace(/\/$/, "");
  const isActive = (to: string) =>
    currentPath === to || (to !== "/os" && currentPath.startsWith(`${to}/`));
  const currentItem = visibleItems.find((item) => isActive(item.to));
  const isSales = roles.some((role) => role === "sales_rep" || role === "business_development");
  const mobileItems = isSales
    ? [
        { label: "Home", to: "/os", icon: Home },
        { label: "Leads", to: "/os/leads", icon: Target },
        { label: "Pipeline", to: "/os/opportunities", icon: HardHat },
        { label: "Messages", to: "/os/messages", icon: MessageCircle },
      ]
    : [
        { label: "Home", to: "/os", icon: Home },
        { label: "Projects", to: "/os/projects", icon: HardHat },
        { label: "Tasks", to: "/os/tasks", icon: CalendarCheck },
        { label: "Messages", to: "/os/messages", icon: MessageCircle },
      ];
  const { data: teamUnread = 0 } = useTeamUnread(session?.userId);

  useEffect(() => {
    setMobileNavOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    const timeout = setTimeout(() => setSearchTerm(term), 250);
    return () => clearTimeout(timeout);
  }, [term]);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link
        to="/os"
        className="flex items-center gap-3 border-b border-[var(--os-border)] px-5 py-6"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-xs font-bold text-accent-foreground">
          DPG
        </span>
        <span>
          <span className="block text-sm font-semibold text-foreground">Outdoor Living</span>
          <span className="block text-xs text-muted-foreground">Team workspace</span>
        </span>
      </Link>
      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => {
          const items = group.items.filter((item) => canSee(item, roles));
          if (items.length === 0) return null;
          const links = (
            <ul className="space-y-1">
              {items.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    activeOptions={{ exact: item.to === "/os" }}
                    activeProps={{ "data-active": "true", "aria-current": "page" }}
                    className="group flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-[var(--os-surface)] hover:text-foreground data-[active=true]:bg-accent/10 data-[active=true]:font-medium data-[active=true]:text-accent"
                  >
                    <item.icon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          );
          return group.collapsible ? (
            <details
              key={`${group.title}-${pathname}`}
              open={items.some((item) => isActive(item.to))}
              className="group/nav mb-1"
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-[var(--os-surface)] hover:text-foreground [&::-webkit-details-marker]:hidden">
                {group.title}
                <ChevronDown
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0 transition-transform group-open/nav:rotate-180"
                />
              </summary>
              {links}
            </details>
          ) : (
            <div key={group.title} className="mb-4 border-b border-[var(--os-border)] pb-4">
              {links}
            </div>
          );
        })}
      </nav>
      <div className="border-t border-[var(--os-border)] p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--os-surface)] text-xs font-semibold text-foreground">
            {initials(session?.fullName ?? "DPG")}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-foreground">{session?.fullName}</p>
            <p className="truncate text-xs text-muted-foreground">
              {session ? ROLE_LABELS[session.primaryRole] : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              setTourOpen(true);
            }}
            aria-label="Portal tour"
            title="Portal tour"
            className="rounded-lg p-2.5 text-muted-foreground hover:bg-[var(--os-surface)] hover:text-foreground"
          >
            <Compass className="h-4 w-4" />
          </button>
          <button
            onClick={signOut}
            aria-label="Sign out"
            title="Sign out"
            className="rounded-lg p-2.5 text-muted-foreground hover:bg-[var(--os-surface)] hover:text-foreground"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="os-root min-h-screen bg-background text-foreground">
      <a
        href="#os-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-accent focus:px-4 focus:py-3 focus:text-accent-foreground"
      >
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-[var(--os-border)] bg-[var(--os-panel)] lg:block">
        {sidebar}
      </aside>

      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent
          side="left"
          className="os-root w-80 max-w-[90vw] border-[var(--os-border)] bg-[var(--os-panel)] p-0 text-foreground"
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            menuButton.current?.focus();
          }}
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          {sidebar}
        </SheetContent>
      </Sheet>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-[var(--os-border)] bg-[var(--os-panel)]/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <button
            className="rounded-lg p-2.5 text-muted-foreground hover:text-foreground lg:hidden"
            aria-label="Open navigation"
            aria-expanded={mobileNavOpen}
            onClick={(event) => {
              menuButton.current = event.currentTarget;
              setMobileNavOpen(true);
            }}
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="hidden text-sm font-medium text-foreground sm:block">
            {currentItem?.label ?? "Workspace"}
          </span>
          <div className="hidden flex-1 sm:block" />
          <button
            ref={searchButton}
            onClick={() => setSearchOpen(true)}
            className="flex h-10 flex-1 items-center gap-2 rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-left text-sm text-muted-foreground hover:border-accent/50 sm:max-w-xs"
          >
            <Search className="h-4 w-4 shrink-0" />
            <span className="truncate">Find a page or record…</span>
          </button>
          <Link
            to="/os/notifications"
            aria-label={
              unread ? `Notifications, ${unread} unread in recent notifications` : "Notifications"
            }
            className="relative rounded-lg p-2.5 text-muted-foreground hover:text-foreground"
          >
            <Bell className="h-5 w-5" />
            {unread > 0 ? (
              <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-accent" />
            ) : null}
          </Link>
        </header>
        <main
          id="os-main"
          tabIndex={-1}
          className="mx-auto max-w-[1600px] px-4 pb-28 pt-7 outline-none sm:px-6 lg:px-8 lg:pb-12"
        >
          {children}
        </main>
        <AssistantLauncher />
        {session ? (
          <>
            <FirstLoginPasswordModal open={session.mustChangePassword} userId={session.userId} />
            <PortalTour
              open={tourOpen && !session.mustChangePassword}
              onOpenChange={setTourOpen}
              userId={session.userId}
              roles={roles}
              completedAt={session.tourCompletedAt}
            />
          </>
        ) : null}
      </div>

      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent
          className="os-root max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-xl gap-0 overflow-hidden rounded-xl border-[var(--os-border)] bg-[var(--os-card)] p-0 text-foreground"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            searchButton.current?.focus();
          }}
        >
          <DialogTitle className="sr-only">Find a page or record</DialogTitle>
          <DialogDescription className="sr-only">
            Open a workspace page, or enter at least two characters to search records.
          </DialogDescription>
          <div className="flex items-center gap-3 border-b border-[var(--os-border)] px-4 pr-12">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              aria-label="Search pages and records"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Search pages, people, projects…"
              className="h-14 min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div className="max-h-[65dvh] overflow-y-auto p-3">
            {visibleItems.filter(
              (item) =>
                !term.trim() || item.label.toLowerCase().includes(term.trim().toLowerCase()),
            ).length > 0 ? (
              <div className="mb-3">
                <p className="px-3 py-2 text-xs font-medium text-muted-foreground">Pages</p>
                {visibleItems
                  .filter(
                    (item) =>
                      !term.trim() || item.label.toLowerCase().includes(term.trim().toLowerCase()),
                  )
                  .map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setSearchOpen(false)}
                      className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-[var(--os-surface)]"
                    >
                      <item.icon className="h-4 w-4 text-muted-foreground" />
                      {item.label}
                    </Link>
                  ))}
              </div>
            ) : null}
            <p className="px-3 py-2 text-xs font-medium text-muted-foreground">Records</p>
            {term.trim().length < 2 ? (
              <p className="px-3 py-3 text-sm text-muted-foreground">
                Type at least two characters to find a record.
              </p>
            ) : isFetching || term !== searchTerm ? (
              <p role="status" className="px-3 py-3 text-sm text-muted-foreground">
                Searching…
              </p>
            ) : visibleHits.length === 0 ? (
              <p className="px-3 py-3 text-sm text-muted-foreground">No matching records.</p>
            ) : (
              visibleHits.map((hit, i) => {
                const content = (
                  <>
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-foreground">{hit.label}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {hit.sub}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{hit.group}</span>
                  </>
                );
                const props = {
                  key: `${hit.group}-${i}`,
                  onClick: () => setSearchOpen(false),
                  className:
                    "flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 hover:bg-[var(--os-surface)]",
                };
                if (hit.id && hit.to === "/os/leads")
                  return (
                    <Link {...props} to="/os/leads/$id" params={{ id: hit.id }}>
                      {content}
                    </Link>
                  );
                if (hit.id && hit.to === "/os/opportunities")
                  return (
                    <Link {...props} to="/os/opportunities/$id" params={{ id: hit.id }}>
                      {content}
                    </Link>
                  );
                if (hit.id && hit.to === "/os/projects")
                  return (
                    <Link {...props} to="/os/projects/$id" params={{ id: hit.id }}>
                      {content}
                    </Link>
                  );
                return (
                  <Link {...props} to={hit.to}>
                    {content}
                  </Link>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[var(--os-border)] bg-[var(--os-panel)] pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {mobileItems.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            activeOptions={{ exact: item.to === "/os" }}
            activeProps={{ "data-active": "true", "aria-current": "page" }}
            className="flex min-h-16 flex-col items-center justify-center gap-1 text-xs text-muted-foreground data-[active=true]:text-accent"
          >
            <span className="relative">
              <item.icon className="h-5 w-5" />
              {item.to === "/os/messages" && teamUnread > 0 ? (
                <span aria-label={`${teamUnread} unread messages`} className="absolute -right-2 -top-1.5 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] font-bold leading-4 text-accent-foreground">
                  {teamUnread > 99 ? "99+" : teamUnread}
                </span>
              ) : null}
            </span>
            {item.label}
          </Link>
        ))}
        <button
          onClick={(event) => {
            menuButton.current = event.currentTarget;
            setMobileNavOpen(true);
          }}
          aria-expanded={mobileNavOpen}
          className="flex min-h-16 flex-col items-center justify-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <Menu className="h-5 w-5" />
          More
        </button>
      </nav>
    </div>
  );
}
