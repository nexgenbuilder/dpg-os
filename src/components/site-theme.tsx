import { createContext, useContext, useEffect } from "react";

export type SiteTheme = "white";
const ThemeContext = createContext<SiteTheme>("white");

export function SiteThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.dataset["siteTheme"] = "white";
    try {
      window.sessionStorage.removeItem("dpg-theme-preview");
      window.localStorage.setItem("dpg-active-theme", "white");
    } catch {
      // ignore storage errors
    }
  }, []);

  return <ThemeContext.Provider value="white">{children}</ThemeContext.Provider>;
}

export function useSiteTheme() {
  return useContext(ThemeContext);
}