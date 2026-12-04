import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight } from "lucide-react";

import heroImage from "@/assets/project-blackhawk.jpg";
import { BeforeAfter } from "@/components/before-after";
import { Button } from "@/components/ui/button";
import { PageHero, SectionHeading, SiteShell } from "@/components/site-shell";
import { portfolioFilters } from "@/lib/site-content";
import { caseStudies } from "@/lib/case-studies";
import { ManagedImage } from "@/components/managed-image";

export const Route = createFileRoute("/portfolio/")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Portfolio | DPG Outdoor Living Projects" },
      {
        name: "description",
        content:
          "Selected Bay Area outdoor living case studies: custom pools, paver driveways, landscapes, patios and outdoor kitchens by DPG Outdoor Living.",
      },
      { property: "og:title", content: "Selected Work | DPG Outdoor Living" },
      {
        property: "og:description",
        content: "Explore completed outdoor environments across the San Francisco Bay Area.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PortfolioPage,
});

function PortfolioPage() {
  const [filter, setFilter] = useState("All");
  const filtered = filter === "All" ? caseStudies : caseStudies.filter((study) => study.type === filter);

  return (
    <SiteShell>
      <PageHero
        eyebrow="Selected work"
        title={
          <>
            BUILT TO BE
            <br />
            <span className="text-accent">EXPERIENCED.</span>
          </>
        }
        copy="A curated selection of outdoor environments shaped around how our clients want to live — from the first site plan to the finished space."
        image={heroImage}
        imageAlt="Completed Blackhawk outdoor living project"
        placementKey="portfolio.hero"
      />

      <section className="section-shell">
        <div className="flex gap-2 overflow-x-auto pb-3">
          {portfolioFilters.map((item) => (
            <Button
              key={item}
              variant="outline"
              onClick={() => setFilter(item)}
              className={`h-9 shrink-0 rounded-none px-4 text-[10px] uppercase ${filter === item ? "border-accent bg-accent text-accent-foreground" : "bg-transparent"}`}
            >
              {item}
            </Button>
          ))}
        </div>

        <div className="mt-6 grid gap-4">
          {filtered.length ? (
            filtered.map((study, index) => (
              <article
                key={study.slug}
                data-motion
                data-motion-item
                className="kinetic-card group grid overflow-hidden border border-border bg-card lg:grid-cols-[minmax(0,1.35fr)_minmax(0,.65fr)]"
              >
                <div className="relative min-h-[320px] overflow-hidden lg:min-h-[520px]">
                  <ManagedImage
                    placementKey={`project.${study.slug}.hero`}
                    fallback={study.heroImage}
                    fallbackAlt={study.heroAlt}
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                    loading="lazy"
                  />
                </div>
                <div className="flex flex-col justify-center p-7 sm:p-10">
                  <span className="display text-4xl text-accent/70">0{index + 1}</span>
                  <h2 className="display mt-3 text-4xl leading-[.95]">{study.title}</h2>
                  <p className="mt-3 text-xs uppercase tracking-[.14em] text-muted-foreground">{study.location}</p>
                  <p className="mt-5 text-sm leading-7 text-muted-foreground">{study.summary}</p>
                  <p className="mt-6 text-[11px] uppercase tracking-[.14em]">{study.scope.join(" · ")}</p>
                  <Link
                    to="/portfolio/$slug"
                    params={{ slug: study.slug }}
                    className="group/link mt-7 inline-flex items-center gap-3 text-xs font-bold uppercase tracking-[0.16em] text-accent"
                  >
                    View case study
                    <ArrowRight className="size-4 transition-transform group-hover/link:translate-x-1" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))
          ) : (
            <div className="border border-border p-12 text-center text-muted-foreground">
              More {filter.toLowerCase()} projects are being prepared for the full portfolio.
            </div>
          )}
        </div>
      </section>

      <section className="border-y border-border bg-secondary py-20 sm:py-24">
        <div className="mx-auto grid max-w-[1500px] gap-10 px-5 sm:px-8 lg:grid-cols-[.55fr_1.45fr] lg:items-center lg:px-10">
          <div>
            <SectionHeading
              eyebrow="Featured transformation"
              title={
                <>
                  FROM PROPERTY
                  <br />
                  <span className="text-muted-foreground">TO DESTINATION.</span>
                </>
              }
            />
            <p className="mt-6 max-w-md text-sm leading-7 text-muted-foreground">
              A complete outdoor transformation featuring a custom pool, patio, outdoor kitchen and landscape design in
              Danville, California.
            </p>
          </div>
          <BeforeAfter />
        </div>
      </section>

      <section className="section-shell text-center">
        <h2 className="display mx-auto max-w-4xl text-5xl leading-[.9] sm:text-7xl">YOUR PROPERTY COULD BE NEXT.</h2>
        <Button asChild className="mt-9 h-14 rounded-none bg-accent px-8 text-xs font-bold uppercase text-accent-foreground hover:bg-accent/90">
          <Link to="/contact">
            Start your project <ArrowRight />
          </Link>
        </Button>
      </section>
    </SiteShell>
  );
}
