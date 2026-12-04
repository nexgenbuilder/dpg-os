import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CalendarClock, CircleDollarSign, FileCheck2 } from "lucide-react";

import heroImage from "@/assets/service-kitchen.jpg";
import { Button } from "@/components/ui/button";
import { PageHero, SectionHeading, SiteShell } from "@/components/site-shell";

export const Route = createFileRoute("/financing")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Financing Available | DPG Outdoor Living" },
      {
        name: "description",
        content:
          "Flexible financing options can help bring your complete outdoor living vision within reach—build now and enjoy it sooner with DPG Outdoor Living.",
      },
      { property: "og:title", content: "Build Now. Enjoy It Sooner. | DPG Outdoor Living" },
      { property: "og:description", content: "Flexible financing options for Bay Area outdoor living projects." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FinancingPage,
});

const steps = [
  { title: "Scope the project", body: "We define the full design and build scope so the investment number is real, not a guess.", icon: FileCheck2 },
  { title: "Review your options", body: "We walk through available financing structures and what each means month to month.", icon: CircleDollarSign },
  { title: "Build on your timeline", body: "With funding in place, construction starts sooner and phases can stay together.", icon: CalendarClock },
];

function FinancingPage() {
  return (
    <SiteShell>
      <PageHero
        eyebrow="Financing available"
        title={
          <>
            BUILD NOW.
            <br />
            <span className="text-accent">ENJOY IT SOONER.</span>
          </>
        }
        copy="Flexible financing options can help bring the complete vision within reach instead of splitting it into years of partial phases."
        image={heroImage}
        imageAlt="Outdoor kitchen and entertaining space built by DPG Outdoor Living"
        placementKey="financing.hero"
      />

      <section className="section-shell">
        <SectionHeading
          eyebrow="How financing works"
          title={
            <>
              THE FULL VISION,
              <br />
              <span className="text-muted-foreground">WITHOUT THE WAIT.</span>
            </>
          }
          copy="Phasing a project over several years often costs more in the long run. Financing lets the design stay whole."
        />
        <div className="mt-12 grid gap-2 md:grid-cols-3">
          {steps.map(({ title, body, icon: Icon }, index) => (
            <div key={title} className="border border-border bg-card p-7">
              <span className="display text-4xl text-accent/70">0{index + 1}</span>
              <Icon className="mt-6 size-6 text-accent" strokeWidth={1.5} />
              <h3 className="display mt-5 text-2xl">{title}</h3>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
        <p className="mt-8 text-[10px] uppercase tracking-[.14em] text-muted-foreground">
          Lending partners, rates and terms to be confirmed before publication.
        </p>
      </section>

      <section className="border-y border-border bg-accent text-accent-foreground">
        <div className="mx-auto grid max-w-[1500px] gap-8 px-5 py-14 sm:px-8 lg:grid-cols-[1fr_auto] lg:items-center lg:px-10">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em]">Ready when you are</p>
            <h2 className="display mt-3 text-5xl leading-none sm:text-7xl">LET'S PRICE YOUR PROJECT.</h2>
            <p className="mt-4 max-w-2xl text-sm opacity-80">Share your scope and we will put real numbers behind the vision.</p>
          </div>
          <Button asChild variant="outline" className="h-14 rounded-none border-accent-foreground bg-transparent px-7 text-xs uppercase text-accent-foreground hover:bg-accent-foreground hover:text-accent">
            <Link to="/contact">
              Start your project <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </SiteShell>
  );
}
