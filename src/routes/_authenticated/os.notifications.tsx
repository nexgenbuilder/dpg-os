import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import { labelize, OsCard, OsEmpty, OsPageHeader, OsPill, shortDate } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/notifications")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [{ title: "Notifications — DPG OS" }, { name: "robots", content: "noindex" }],
  }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const qc = useQueryClient();
  const { data: session } = useOsSession();

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["os-notifications-page", session?.userId],
    enabled: Boolean(session?.userId),
    queryFn: async () => {
      const { data } = await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(60);
      return data ?? [];
    },
  });

  const markRead = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase
        .from("notifications")
        .update({ is_read: true })
        .in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["os-notifications-page", session?.userId] });
      qc.invalidateQueries({ queryKey: ["os-notifications", session?.userId] });
    },
  });

  const unread = rows.filter((n) => !n.is_read);

  return (
    <>
      <OsPageHeader
        eyebrow="Command Center"
        title="Notifications"
        subtitle="New leads, task deadlines, project material needs, invoices and payments."
        actions={
          unread.length > 0 ? (
            <button
              onClick={() => markRead.mutate(unread.map((n) => n.id))}
              className="h-9 rounded-sm border border-[var(--os-border)] px-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground hover:text-foreground"
            >
              Mark all read
            </button>
          ) : undefined
        }
      />

      <OsCard className="p-0">
        {isLoading ? (
          <OsEmpty message="Loading notifications…" />
        ) : rows.length === 0 ? (
          <OsEmpty message="Nothing here yet." />
        ) : (
          <ul className="divide-y divide-[var(--os-border)]">
            {rows.map((n) => (
              <li key={n.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                <span
                  className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${n.is_read ? "bg-[var(--os-border)]" : "bg-accent"}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-foreground">{n.title}</p>
                  {n.body ? <p className="text-xs text-muted-foreground">{n.body}</p> : null}
                  <p className="mt-1 text-xs text-muted-foreground">{shortDate(n.created_at)}</p>
                </div>
                <OsPill label={labelize(n.event_type)} />
                {!n.is_read ? (
                  <button
                    onClick={() => markRead.mutate([n.id])}
                    className="text-xs uppercase tracking-[0.14em] text-accent"
                  >
                    Mark read
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </OsCard>
    </>
  );
}
