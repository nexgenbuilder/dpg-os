import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Moon, Sun } from "lucide-react";

import { OsCard, OsEmpty, OsPageHeader, OsPill } from "@/components/os/os-ui";
import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";

export const Route = createFileRoute("/_authenticated/os/appearance")({
  head: () => ({ meta: [{ title: "Website Appearance — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: AppearancePage,
});

type Theme = "dark" | "white";

function AppearancePage() {
  const { data: session } = useOsSession();
  const admin = session?.roles.includes("owner_admin");
  const client = useQueryClient();
  const { data: active = "dark", isLoading } = useQuery({ queryKey: ["site-appearance-admin"], queryFn: async () => {
    const { data, error } = await supabase.from("site_settings").select("setting_value").eq("setting_key", "appearance").single();
    if (error) throw error;
    const value = data.setting_value as { activeTheme?: Theme };
    return value.activeTheme === "white" ? "white" : "dark";
  }});
  const activate = useMutation({ mutationFn: async (theme: Theme) => {
    const { error } = await supabase.from("site_settings").upsert({ setting_key: "appearance", setting_value: { activeTheme: theme }, updated_by: session?.userId ?? null }, { onConflict: "setting_key" });
    if (error) throw error;
    await supabase.from("audit_events").insert({ actor_id: session?.userId ?? null, actor_name: session?.fullName ?? null, action: "WEBSITE_THEME_CHANGED", record_type: "site_setting", record_label: "Website appearance", previous_value: active, new_value: theme });
  }, onSuccess: () => { client.invalidateQueries({ queryKey: ["site-appearance-admin"] }); client.invalidateQueries({ queryKey: ["site-appearance"] }); }});
  const preview = (theme: Theme) => { window.sessionStorage.setItem("dpg-theme-preview", theme); window.open("/", "_blank", "noopener,noreferrer"); };

  if (!admin) return <><OsPageHeader eyebrow="Website" title="APPEARANCE" /><OsCard><OsEmpty message="Website appearance is limited to owner and admin accounts." /></OsCard></>;
  return <>
    <OsPageHeader eyebrow="Website" title="APPEARANCE" subtitle="Privately preview both client presentations, then choose the version visitors see." />
    {isLoading ? <OsCard><OsEmpty message="Loading appearance…" /></OsCard> : <div className="grid gap-4 lg:grid-cols-2">
      {(["dark", "white"] as Theme[]).map((theme) => <OsCard key={theme} className="overflow-hidden p-0">
        <div className={`grid min-h-64 place-content-center border-b border-[var(--os-border)] ${theme === "dark" ? "bg-[#0a0a0a] text-white" : "bg-white text-black"}`}>
          {theme === "dark" ? <Moon className="mx-auto size-8 text-accent" /> : <Sun className="mx-auto size-8 text-accent" />}
          <p className="display mt-5 text-5xl">{theme === "dark" ? "BOLD / MODERN" : "CLEAN / ELEVATED"}</p>
          <p className="mt-3 text-center text-xs uppercase opacity-60">{theme === "dark" ? "Cinematic darkness" : "Architectural daylight"}</p>
        </div>
        <div className="p-5"><div className="flex items-center justify-between"><h2 className="display text-2xl">{theme === "dark" ? "Dark presentation" : "White presentation"}</h2>{active === theme ? <OsPill label="Live" tone="good" /> : <OsPill label="Not live" tone="muted" />}</div>
          {theme === "white" ? <p className="mt-3 text-xs text-muted-foreground">Uses a clean black wordmark until your final transparent black-letter logo is uploaded.</p> : null}
          <div className="mt-5 flex gap-2"><button onClick={() => preview(theme)} className="inline-flex items-center gap-2 border border-[var(--os-border)] px-4 py-2 text-[10px] font-bold uppercase text-muted-foreground hover:border-accent hover:text-accent">Preview <ExternalLink className="size-3" /></button><button disabled={active === theme || activate.isPending} onClick={() => activate.mutate(theme)} className="bg-accent px-4 py-2 text-[10px] font-bold uppercase text-accent-foreground disabled:opacity-40">Make live</button></div>
        </div>
      </OsCard>)}
    </div>}
  </>;
}