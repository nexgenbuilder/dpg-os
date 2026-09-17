import { useEffect, useState } from "react";

import logoAsset from "@/assets/dpg-logo.png.asset.json";
import { useSiteTheme } from "@/components/site-theme";

export function ThemeLogo({ className = "" }: { className?: string }) {
  const theme = useSiteTheme();
  if (theme === "white") {
    return (
      <span className={`inline-flex items-stretch gap-3 ${className}`} aria-label="DPG Outdoor Living">
        <span className="w-1.5 bg-accent" />
        <span className="display text-left text-foreground">DPG<br /><span className="text-[.42em] font-semibold">Outdoor Living</span></span>
      </span>
    );
  }
  return <img src={logoAsset.url} alt="DPG Outdoor Living" className={className} />;
}

export function HomeIntro() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVisible(false);
      return;
    }
    const timer = window.setTimeout(() => setVisible(false), 2200);
    const skip = () => setVisible(false);
    window.addEventListener("pointerdown", skip, { once: true });
    window.addEventListener("keydown", skip, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
    };
  }, []);
  if (!visible) return null;
  return (
    <div className="site-intro" role="status" aria-label="DPG Outdoor Living introduction">
      <ThemeLogo className="site-intro-logo h-auto w-64" />
      <p className="site-intro-tagline">DREAM. DESIGN. BUILD.</p>
    </div>
  );
}