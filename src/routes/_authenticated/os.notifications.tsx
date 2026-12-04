import {readCompleteRows} from "@/lib/agent-core/complete-rows";
import {markOwnAlertRead} from "@/lib/employee-communication-brief-data";
import { createFileRoute, Link } from "@tanstack/react-router";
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

  const { data: allRows = [], isLoading, error, refetch } = useQuery({
    queryKey: ["os-notifications-page", session?.userId],
    enabled: Boolean(session?.userId),
    queryFn: async () => {
      if(!session?.userId)throw Error("Sign in again.");
      const identity=await supabase.auth.getUser();
      if(identity.error||identity.data.user?.id!==session.userId)throw Error("Sign in again.");
      const profile=await supabase.from("profiles").select("is_active").eq("id",session.userId).maybeSingle();
      if(profile.error||profile.data?.is_active!==true)throw Error("Active employee profile required.");
      return readCompleteRows((from,to)=>supabase.from("notifications").select("*",{count:"exact"}).eq("user_id",session.userId).order("created_at",{ascending:false}).order("id").range(from,to));

    },
  });

  const markRead = useMutation({
    mutationFn: async (ids: string[]) => {
      if(!session?.userId||ids.length>60||ids.some(id=>!rows.some(n=>n.id===id)))throw Error("Select your visible alerts.");
      for(const id of ids)await markOwnAlertRead(supabase,id);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["os-notifications-page", session?.userId] });
      qc.invalidateQueries({ queryKey: ["os-notifications", session?.userId] });
      qc.invalidateQueries({ queryKey: ["os-communications"] });
    },
  });

  const rows=allRows.slice(0,60);
  const unread = rows.filter((n) => !n.is_read);
  const totalUnread=allRows.filter(n=>!n.is_read).length;

  return (
    <>
      <OsPageHeader
        eyebrow="Command Center"
        title="Notifications"
        subtitle="New leads, task deadlines, project material needs, invoices and payments."
        actions={
          unread.length > 0 ? (
            <button
              disabled={markRead.isPending} onClick={() => markRead.mutate(unread.map((n) => n.id))}
              className="h-9 rounded-sm border border-[var(--os-border)] px-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground hover:text-foreground"
            >
              Mark visible alerts read
            </button>
          ) : undefined
        }
      />

      {markRead.error&&<p role="alert" className="mb-3 text-sm text-destructive">{markRead.error.message} Some alerts may already have been marked read.</p>}
      {!error&&<p className="mb-3 text-xs text-muted-foreground">{totalUnread} unread alerts · Showing {rows.length} of {allRows.length}. Read status does not complete work.</p>}
      <OsCard className="p-0">
        {error ? <div className="p-4"><p role="alert" className="text-sm text-destructive">{error.message}</p><button className="text-sm text-accent" onClick={()=>void refetch()}>Retry</button></div> : isLoading ? (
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
                  {n.event_type==="mention"&&<Link to="/os/communications" className="text-xs text-accent">Review my tagged communications</Link>}
                </div>
                <OsPill label={labelize(n.event_type)} />
                {!n.is_read ? (
                  <button
                    disabled={markRead.isPending} onClick={() => markRead.mutate([n.id])}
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