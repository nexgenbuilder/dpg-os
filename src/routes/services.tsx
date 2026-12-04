import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import heroImage from "@/assets/service-pool.jpg";
import { Button } from "@/components/ui/button";
import { PageHero, SectionHeading, SiteShell } from "@/components/site-shell";
import { servicePages } from "@/lib/service-pages";
import { processSteps, services } from "@/lib/site-content";
import { ManagedImage } from "@/components/managed-image";

export const Route = createFileRoute("/services")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Outdoor Living Services | DPG Outdoor Living" },
      {
        name: "description",
        content:
          "Driveways, landscape design, patios, pools, outdoor kitchens and pergolas designed and built by one Bay Area design-build team.",
      },
      { property: "og:title", content: "Outdoor Living Services | DPG Outdoor Living" },
      {
        property: "og:description",
        content: "Six core services, one accountable design-build team across the San Francisco Bay Area.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ServicesPage,
});

function ServicesPage() {
  return (
    <SiteShell>
      <PageHero
        eyebrow="What we build"
        title={
          <>
            COMPLETE
            <br />
            OUTDOOR LIVING
            <br />
            <span className="text-accent">SOLUTIONS.</span>
          </>
        }
        copy="From driveways and landscaping to pools, patios, outdoor kitchens and structures—designed, engineered and built under one roof."
        image={heroImage}
        imageAlt="Custom pool and patio built by DPG Outdoor Living"
        placementKey="services.hero"
      />

      <section className="section-shell">
        <SectionHeading
          eyebrow="Services"
          title={
            <>
              SEVEN DISCIPLINES.
              <br />
              <span className="text-muted-foreground">ONE ACCOUNTABLE TEAM.</span>
            </>
          }
          copy="Every service below can stand alone or combine into a complete outdoor living environment."
        />
        <div className="mt-12 grid gap-2 lg:grid-cols-2">
          {services.map(({ name, detail, image, icon: Icon }) => {
            const servicePage = servicePages.find((item) => item.name === name);
            return (
              <article key={name} className="group grid overflow-hidden border border-border bg-card sm:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)]">
                <div className="aspect-[4/3] overflow-hidden sm:aspect-auto sm:min-h-64">
                  <ManagedImage placementKey={`service.${servicePage?.slug.slice(1) ?? "synthetic-lawns"}.card`} fallback={image} fallbackAlt={`${name} by DPG Outdoor Living`} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" loading="lazy" />
                </div>
                <div className="flex flex-col justify-center p-6 sm:p-8">
                  <Icon className="size-6 text-accent" strokeWidth={1.5} />
                  <h3 className="display mt-5 text-3xl">{name}</h3>
                  <p className="mt-3 text-sm leading-6 text-muted-foreground">{detail}</p>
                  {name === "Synthetic Lawns" ? <ul className="mt-4 space-y-1 text-xs uppercase text-muted-foreground"><li>Durability & versatile applications</li><li>Water conservation</li><li>Allergy-friendly</li></ul> : null}
                  {servicePage ? (
                    <Link
                      to={servicePage.slug}
                      className="mt-6 inline-flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.16em] text-accent"
                    >
                      Explore {name}
                      <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                    </Link>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="border-y border-border bg-secondary py-20 sm:py-24">
        <div className="mx-auto max-w-[1500px] px-5 sm:px-8 lg:px-10">
          <SectionHeading
            eyebrow="How it comes together"
            title={
              <>
                ONE VISION.
                <br />
                <span className="text-muted-foreground">FROM DESIGN TO COMPLETION.</span>
              </>
            }
          />
          <div className="mt-10 grid gap-2 md:grid-cols-3 lg:grid-cols-5">
            {processSteps.map((step) => (
              <div key={step.number} className="border border-border bg-card p-6">
                <span className="grid size-8 place-items-center rounded-full bg-accent text-[10px] font-bold text-accent-foreground">{step.number}</span>
                <h3 className="display mt-6 text-2xl">{step.title}</h3>
                <p className="mt-3 text-xs leading-5 text-muted-foreground">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section-shell text-center">
        <h2 className="display mx-auto max-w-4xl text-5xl leading-[.9] sm:text-7xl">READY TO SCOPE YOUR PROJECT?</h2>
        <p className="mx-auto mt-6 max-w-xl text-sm leading-7 text-muted-foreground">Tell us what you are considering and we will shape the design, plan and build around it.</p>
        <Button asChild className="mt-9 h-14 rounded-none bg-accent px-8 text-xs font-bold uppercase text-accent-foreground hover:bg-accent/90">
          <Link to="/contact">
            Start your project <ArrowRight />
          </Link>
        </Button>
      </section>
    </SiteShell>
  );
}
