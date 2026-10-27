import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { loadBriefing, resolveSince } from "@/lib/briefing/briefing";
import { useOsSession } from "@/lib/os-session";
import { OsCard } from "@/components/os/os-ui";

const visitKey = (userId: string) => `dpg-os:last-visit:${userId}`;

/** Personal, read-only daily briefing with a "since your last visit" catch-up. */
export function DailyBriefing() {
  const { data: session } = useOsSession();
  const [since, setSince] = useState<number | null>(null);
  const read = useRef(false);

  // Remember the previous visit, then mark this one (stored on this device only).
  useEffect(() => {
    if (!session || read.current) return;
    read.current = true;
    const key = visitKey(session.userId);
    setSince(resolveSince(window.localStorage.getItem(key), Date.now()));
    window.localStorage.setItem(key, new Date().toISOString());
  }, [session]);

  const { data, isLoading } = useQuery({
    queryKey: ["daily-briefing", session?.userId, since],
    enabled: !!session && since !== null,
    queryFn: () => loadBriefing(supabase, { userId: session!.userId, roles: session!.roles, since: since! }),
  });

  if (!session || isLoading || !data) return null;
  const c = data.sinceCounts;
  const catchUp = [
    c.notifications && `${c.notifications} notification${c.notifications === 1 ? "" : "s"}`,
    c.teamMessages && `${c.teamMessages} team message${c.teamMessages === 1 ? "" : "s"}`,
    c.tasksAssigned && `${c.tasksAssigned} new task${c.tasksAssigned === 1 ? "" : "s"} for you`,
    c.leads && `${c.leads} new lead${c.leads === 1 ? "" : "s"}`,
    c.decisions && `${c.decisions} team decision${c.decisions === 1 ? "" : "s"}`,
  ].filter(Boolean) as string[];
  const sinceLabel = new Date(data.since).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });

  return (
    <OsCard className="mb-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">Your briefing</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Since {sinceLabel}: {catchUp.length ? catchUp.join(" · ") : "nothing new."}
          </p>
        </div>
        <Link
          to="/os/ask"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
        >
          <Sparkles className="h-4 w-4" /> Ask DPG to walk me through it
        </Link>
      </div>
      {data.sections.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">You're all caught up — nothing overdue or waiting on you.</p>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {data.sections.map((s) => (
            <div key={s.key}>
              <p className="mb-2 text-sm font-semibold">{s.title}</p>
              <ul className="space-y-1.5">
                {s.items.map((it, n) => (
                  <li key={n} className="text-sm">
                    {it.href ? (
                      <a href={it.href} className="font-medium hover:underline">{it.label}</a>
                    ) : (
                      <span className="font-medium">{it.label}</span>
                    )}
                    {it.detail && (
                      <span className={it.tone === "urgent" ? "text-destructive" : "text-muted-foreground"}> — {it.detail}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </OsCard>
  );
}
