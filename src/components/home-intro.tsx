import { useEffect, useState } from "react";

import logoAsset from "@/assets/dpg-logo.png.asset.json";
import blackLogoAsset from "@/assets/dpg-logo-black.png.asset.json";
export function ThemeLogo({ className = "" }: { className?: string }) {
  return (
    <span className={`theme-logo ${className}`} role="img" aria-label="DPG Outdoor Living">
      <img src={logoAsset.url} alt="" className="theme-logo-dark" />
      <img src={blackLogoAsset.url} alt="" className="theme-logo-white" />
    </span>
  );
}

export function HomeIntro() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVisible(false);
      return;
    }
    const timer = window.setTimeout(() => setVisible(false), 2400);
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
      <div className="site-intro-mark">
        <ThemeLogo className="site-intro-logo h-auto w-64" />
      </div>
      <p className="site-intro-tagline">DREAM. DESIGN. BUILD.</p>
    </div>
  );
}