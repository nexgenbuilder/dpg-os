import { createContext, useContext, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

export type SiteTheme = "dark" | "white";
const ThemeContext = createContext<SiteTheme>("dark");

export function SiteThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<SiteTheme>(() => {
    if (typeof document === "undefined") return "dark";
    return document.documentElement.dataset["siteTheme"] === "white" ? "white" : "dark";
  });
  const { data } = useQuery({
    queryKey: ["site-appearance"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data: setting } = await supabase
        .from("site_settings")
        .select("setting_value")
        .eq("setting_key", "appearance")
        .maybeSingle();
      const value = setting?.setting_value as { activeTheme?: SiteTheme } | null;
      return value?.activeTheme === "white" ? "white" : "dark";
    },
  });

  useEffect(() => {
    const preview = window.sessionStorage.getItem("dpg-theme-preview");
    const next = preview === "white" || preview === "dark" ? preview : data;
    if (!next) return;
    setTheme(next);
    document.documentElement.dataset["siteTheme"] = next;
    window.localStorage.setItem("dpg-active-theme", next);
  }, [data]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useSiteTheme() {
  return useContext(ThemeContext);
}