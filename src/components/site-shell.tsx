import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, Hammer, HardHat, Home, Menu, Phone, Tv, X } from "lucide-react";

import { ThemeLogo } from "@/components/home-intro";
import { ManagedImage } from "@/components/managed-image";
import { Button } from "@/components/ui/button";
import { PHONE_DISPLAY, PHONE_HREF, navItems } from "@/lib/site-content";
import { SiteMotion } from "@/components/site-motion";

function TopBanner() {
  return (
    <div
      className="fixed inset-x-0 top-0 z-[60] flex h-8 items-center justify-center gap-2 border-b border-border bg-background/95 px-4 text-[10px] font-bold uppercase tracking-[0.16em] text-foreground backdrop-blur-md animate-[fade-in_.6s_ease-out]"
      aria-label="Featured on HGTV"
    >
      <Tv className="size-3.5 text-accent" aria-hidden="true" />
      <span>Featured on HGTV</span>
    </div>
  );
}

export function ArrowLink({ children, to = "/contact" }: { children: React.ReactNode; to?: string }) {
  return (
    <Link to={to} className="group inline-flex items-center gap-3 text-xs font-bold uppercase tracking-[0.16em] text-accent">
      {children}
      <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
    </Link>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  copy,
}: {
  eyebrow: string;
  title: React.ReactNode;
  copy?: string;
}) {
  return (
    <div className="kinetic-heading grid gap-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,.6fr)] lg:items-end" data-motion>
      <div>
        <p className="eyebrow kinetic-eyebrow">{eyebrow}</p>
        <div className="kinetic-title-mask"><h2 className="display mt-3 max-w-4xl text-4xl leading-[.9] sm:text-6xl lg:text-7xl">{title}</h2></div>
      </div>
      {copy ? <p className="max-w-lg text-sm leading-7 text-muted-foreground lg:pb-1">{copy}</p> : null}
    </div>
  );
}

export function PageHero({
  eyebrow,
  title,
  copy,
  image,
  imageAlt,
  placementKey,
}: {
  eyebrow: string;
  title: React.ReactNode;
  copy: string;
  image: string;
  imageAlt: string;
  placementKey?: string;
}) {
  return (
    <section className="page-hero relative min-h-[520px] overflow-hidden border-b border-border pt-28">
      <ManagedImage
        placementKey={placementKey ?? "unmanaged"}
        fallback={image}
        fallbackAlt={imageAlt}
        className="page-hero-image absolute inset-0 h-full w-full object-cover"
        loading="eager"
      />
      <div className="absolute inset-0 bg-[linear-gradient(90deg,var(--background)_6%,var(--hero-overlay)_58%,transparent_100%)]" />
      <div className="relative mx-auto flex min-h-[440px] max-w-[1500px] items-end px-5 pb-14 sm:px-8 lg:items-center lg:px-10 lg:pb-0">
        <div className="page-hero-content max-w-2xl">
          <p className="eyebrow kinetic-eyebrow">{eyebrow}</p>
          <div className="kinetic-title-mask"><h1 className="display mt-4 text-[clamp(2.75rem,6vw,6rem)] leading-[.84]">{title}</h1></div>
          <p className="kinetic-copy mt-6 max-w-xl text-sm leading-7 text-foreground/85">{copy}</p>
        </div>
      </div>
    </section>
  );
}

function Header({ menuOpen, setMenuOpen }: { menuOpen: boolean; setMenuOpen: (open: boolean) => void }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 30);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-8 z-50 border-b border-border/70 bg-background/95 backdrop-blur-md transition-all ${scrolled ? "h-16" : "h-20"}`}
    >
      <div className="mx-auto grid h-full max-w-[1500px] grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 sm:px-8 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:px-10">
        <Link to="/" aria-label="DPG Outdoor Living home" className="min-w-0">
          <ThemeLogo className={`w-auto transition-all ${scrolled ? "h-9 text-4xl" : "h-11 text-5xl"}`} />
        </Link>
        <nav aria-label="Primary navigation" className="hidden items-center justify-center gap-5 xl:flex">
          {navItems.map((item) => (
            <Link key={item.label} to={item.to} className="nav-link" activeProps={{ className: "text-accent" }}>
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-5 lg:flex">
          <Link to="/auth" className="nav-link text-muted-foreground hover:text-accent">
            Portal
          </Link>
          <a href={PHONE_HREF} className="flex items-center gap-2 text-xs font-bold">
            <Phone className="size-4 text-accent" />
            {PHONE_DISPLAY}
          </a>
          <Button asChild className="h-11 rounded-none bg-accent px-5 text-xs font-bold uppercase text-accent-foreground hover:bg-accent/90">
            <Link to="/contact">
              Start your project <ArrowRight />
            </Link>
          </Button>
        </div>
        <Button
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          variant="ghost"
          size="icon"
          className="rounded-none lg:hidden"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X /> : <Menu />}
        </Button>
      </div>
      {menuOpen ? (
        <nav className="mobile-menu absolute inset-x-0 top-full border-b border-border bg-background p-5 lg:hidden">
          <div className="grid gap-1">
            {navItems.map((item, index) => (
              <Link
                key={item.label}
                to={item.to}
                onClick={() => setMenuOpen(false)}
                className="border-b border-border px-2 py-4 text-sm font-bold uppercase"
                style={{ animationDelay: `${index * 45}ms` }}
              >
                {item.label}
              </Link>
            ))}
            <Link to="/contact" onClick={() => setMenuOpen(false)} className="border-b border-border px-2 py-4 text-sm font-bold uppercase">
              Contact
            </Link>
            <Link to="/auth" onClick={() => setMenuOpen(false)} className="border-b border-border px-2 py-4 text-sm font-bold uppercase text-muted-foreground">
              Team portal
            </Link>
          </div>
          <Button asChild className="mt-5 h-12 w-full rounded-none bg-accent text-accent-foreground">
            <Link to="/contact" onClick={() => setMenuOpen(false)}>
              Start your project <ArrowRight />
            </Link>
          </Button>
        </nav>
      ) : null}
    </header>
  );
}

function Footer() {
  return (
    <footer className="border-t border-border bg-secondary pb-10 pt-16">
      <div className="mx-auto max-w-[1500px] px-5 sm:px-8 lg:px-10">
        <div className="grid gap-12 border-b border-border pb-14 lg:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <ThemeLogo className="h-auto w-72 max-w-full text-7xl" />
            <p className="mt-6 max-w-sm text-sm leading-6 text-muted-foreground">
              Award-winning landscape design and construction for complete outdoor living.
            </p>
          </div>
          <div>
            <p className="eyebrow">Explore</p>
            <div className="mt-5 grid grid-cols-2 gap-3 text-xs uppercase">
              {navItems.map((item) => (
                <Link key={item.label} to={item.to} className="hover:text-accent">
                  {item.label}
                </Link>
              ))}
              <Link to="/contact" className="hover:text-accent">
                Contact
              </Link>
              <Link to="/auth" className="hover:text-accent">
                Team portal
              </Link>
            </div>
          </div>
          <div>
            <p className="eyebrow">Start a conversation</p>
            <a href={PHONE_HREF} className="display mt-5 block text-3xl">
              {PHONE_DISPLAY}
            </a>
            <p className="mt-4 text-xs uppercase text-muted-foreground">Serving the San Francisco Bay Area</p>
          </div>
        </div>
        <div className="grid gap-4 pt-6 text-[10px] uppercase tracking-[.12em] text-muted-foreground sm:grid-cols-[1fr_auto]">
          <p>© 2026 DPG Outdoor Living. Presentation concept.</p>
          <p>Dream · Design · Build</p>
        </div>
      </div>
    </footer>
  );
}

export function SiteShell({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen overflow-x-hidden bg-background pb-16 text-foreground lg:pb-0">
      <SiteMotion />
      <TopBanner />
      <Header menuOpen={menuOpen} setMenuOpen={setMenuOpen} />
      <main>{children}</main>
      <Footer />
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-50 grid h-16 grid-cols-5 border-t border-border bg-background/98 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <Link to="/" className="flex flex-col items-center justify-center gap-1 text-[9px] uppercase text-muted-foreground">
          <Home className="size-4" />
          Home
        </Link>
        <Link to="/services" className="flex flex-col items-center justify-center gap-1 text-[9px] uppercase text-muted-foreground">
          <Hammer className="size-4" />
          Services
        </Link>
        <Link to="/portfolio" className="flex flex-col items-center justify-center gap-1 text-[9px] uppercase text-muted-foreground">
          <HardHat className="size-4" />
          Projects
        </Link>
        <a href={PHONE_HREF} className="flex flex-col items-center justify-center gap-1 bg-accent text-[9px] uppercase text-accent-foreground">
          <Phone className="size-4" />
          Call
        </a>
        <Button variant="ghost" onClick={() => setMenuOpen(true)} className="h-full flex-col gap-1 rounded-none px-1 text-[9px] uppercase">
          <Menu className="size-4" />
          Menu
        </Button>
      </nav>
    </div>
  );
}
