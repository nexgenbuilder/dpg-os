import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Star } from "lucide-react";

import heroImage from "@/assets/service-landscape.jpg";
import drivewayImage from "@/assets/service-driveway.jpg";
import { Button } from "@/components/ui/button";
import { PageHero, SectionHeading, SiteShell } from "@/components/site-shell";
import { metrics, principles } from "@/lib/site-content";
import { ManagedImage } from "@/components/managed-image";

export const Route = createFileRoute("/about")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "About DPG Outdoor Living | Three Decades of Building Differently" },
      {
        name: "description",
        content:
          "DPG Outdoor Living is a Bay Area design-build contractor bringing design, planning and construction together under one roof for over 30 years.",
      },
      { property: "og:title", content: "Built on Experience | DPG Outdoor Living" },
      { property: "og:description", content: "Rooted in the Bay Area. Built for what's next." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <SiteShell>
      <PageHero
        eyebrow="Built on experience"
        title={
          <>
            THREE DECADES
            <br />
            OF BUILDING
            <br />
            <span className="text-accent">DIFFERENTLY.</span>
          </>
        }
        copy="DPG Outdoor Living brings design, planning and construction together so clients work with one team from first sketch to final walkthrough."
        image={heroImage}
        imageAlt="Mature Bay Area landscape designed and built by DPG Outdoor Living"
        placementKey="about.hero"
      />

      <section aria-label="Company achievements" className="border-b border-border bg-secondary">
        <div className="mx-auto grid max-w-[1500px] grid-cols-2 px-4 sm:px-8 lg:grid-cols-5 lg:px-10">
          {metrics.map(({ value, label, icon: Icon }, index) => (
            <div key={label} className={`flex min-h-28 items-center gap-3 border-border px-3 py-5 sm:px-5 ${index < 4 ? "border-r" : ""} ${index === 4 ? "col-span-2 border-t lg:col-span-1 lg:border-t-0" : ""}`}>
              <Icon className="size-6 shrink-0 text-accent" strokeWidth={1.5} />
              <div>
                <p className="display text-2xl leading-none sm:text-3xl">{value}</p>
                <p className="mt-2 text-[9px] uppercase text-muted-foreground sm:text-[10px]">{label}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="section-shell">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div className="relative min-h-[420px] overflow-hidden border border-border">
            <ManagedImage placementKey="about.story" fallback={drivewayImage} fallbackAlt="Established DPG craftsmanship at a finished Bay Area residence" className="absolute inset-0 h-full w-full object-cover grayscale-[30%]" loading="lazy" />
          </div>
          <div className="flex flex-col justify-center">
            <p className="eyebrow">The DPG story</p>
            <h2 className="display mt-4 text-5xl leading-[.9] sm:text-6xl">
              ROOTED IN THE BAY AREA.
              <br />
              <span className="text-muted-foreground">BUILT FOR WHAT'S NEXT.</span>
            </h2>
            <p className="mt-7 text-sm leading-7 text-muted-foreground">
              For over three decades DPG has built outdoor environments across the San Francisco Bay Area—driveways, landscapes, pools, patios, kitchens and structures. What has never changed is the belief that the design should be drawn by the same team that builds it.
            </p>
            <p className="mt-5 text-sm leading-7 text-muted-foreground">
              That single-team approach removes the gaps where budgets slip and details get lost. Clients get one plan, one schedule and one group of people accountable for the finished result.
            </p>
            <p className="mt-8 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              Founder photography and company history to be confirmed and replaced with approved materials.
            </p>
          </div>
        </div>
      </section>

      <section className="border-y border-border bg-secondary py-20 sm:py-24">
        <div className="mx-auto max-w-[1500px] px-5 sm:px-8 lg:px-10">
          <SectionHeading eyebrow="What we stand on" title={<>PRINCIPLES BEHIND EVERY BUILD.</>} />
          <div className="mt-10 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
            {principles.map(({ label, icon: Icon }) => (
              <div key={label} className="border border-border bg-card p-5 text-center">
                <Icon className="mx-auto size-7 text-accent" strokeWidth={1.5} />
                <p className="mt-5 text-[11px] font-bold uppercase leading-5">{label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section-shell">
        <div className="mx-auto max-w-4xl text-center">
          <div className="flex justify-center gap-1 text-accent">
            {[1, 2, 3, 4, 5].map((item) => (
              <Star key={item} className="size-4 fill-current" />
            ))}
          </div>
          <blockquote className="display mt-7 text-4xl leading-[1.03] sm:text-5xl">
            “EXCEPTIONAL WORK, FROM THE FIRST CONVERSATION TO THE FINAL WALKTHROUGH.”
          </blockquote>
          <p className="mt-8 text-xs uppercase text-muted-foreground">Homeowner · Danville, California · Complete Outdoor Living</p>
          <Button asChild className="mt-10 h-14 rounded-none bg-accent px-8 text-xs font-bold uppercase text-accent-foreground hover:bg-accent/90">
            <Link to="/contact">
              Start your project <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </SiteShell>
  );
}
