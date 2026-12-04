import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Sparkles } from "lucide-react";

import heroImage from "@/assets/dpg-visualizer.jpg";
import { Button } from "@/components/ui/button";
import { PageHero, SectionHeading, SiteShell } from "@/components/site-shell";
import { principles, processSteps } from "@/lib/site-content";

export const Route = createFileRoute("/process")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Our Design-Build Process | DPG Outdoor Living" },
      {
        name: "description",
        content:
          "Discover, Design, Plan, Build, Deliver — the five-stage DPG Outdoor Living process that carries a project from first conversation to final walkthrough.",
      },
      { property: "og:title", content: "One Vision, From Design to Completion | DPG Outdoor Living" },
      { property: "og:description", content: "A proven five-stage design-build process with one accountable team." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProcessPage,
});

function ProcessPage() {
  return (
    <SiteShell>
      <PageHero
        eyebrow="The DPG process"
        title={
          <>
            ONE VISION.
            <br />
            FROM DESIGN TO
            <br />
            <span className="text-accent">COMPLETION.</span>
          </>
        }
        copy="Design and construction under one roof means fewer handoffs, clearer accountability and a result that matches the plan."
        image={heroImage}
        imageAlt="Landscape blueprint transitioning into a finished outdoor environment"
        placementKey="process.hero"
      />

      <section className="section-shell">
        <div className="grid gap-2">
          {processSteps.map((step) => (
            <article key={step.number} data-motion data-motion-item className="kinetic-card grid gap-6 border border-border bg-card p-7 sm:p-10 lg:grid-cols-[120px_minmax(0,.7fr)_minmax(0,1.3fr)] lg:items-center">
              <span className="display text-6xl text-accent/70">{step.number}</span>
              <h2 className="display text-4xl">{step.title}</h2>
              <div>
                <p className="text-sm leading-7 text-muted-foreground">{step.body}</p>
                <p className="mt-4 whitespace-pre-line text-[11px] uppercase tracking-[.14em] text-muted-foreground">{step.details}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-secondary py-20 sm:py-24">
        <div className="mx-auto max-w-[1500px] px-5 sm:px-8 lg:px-10">
          <SectionHeading
            eyebrow="The DPG difference"
            title={
              <>
                MORE THAN A CONTRACTOR.
                <br />
                <span className="text-muted-foreground">A BETTER WAY TO BUILD.</span>
              </>
            }
          />
          <div className="mt-10 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
            {principles.map(({ label, icon: Icon }) => (
              <div key={label} data-motion data-motion-item className="kinetic-card border border-border bg-card p-5 text-center">
                <Icon className="mx-auto size-7 text-accent" strokeWidth={1.5} />
                <p className="mt-5 text-[11px] font-bold uppercase leading-5">{label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section-shell">
        <div className="grid gap-8 border border-border bg-card p-8 sm:p-12 lg:grid-cols-[1.2fr_.8fr] lg:items-center">
          <div>
            <span className="inline-flex items-center gap-2 border border-accent bg-accent/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-accent">
              <Sparkles className="size-3" aria-hidden="true" /> Coming soon
            </span>
            <h2 className="display mt-5 text-5xl leading-[.9] sm:text-6xl">
              SEE IT <span className="text-accent">BEFORE</span> WE BUILD IT.
            </h2>
            <p className="mt-5 max-w-xl text-sm leading-7 text-muted-foreground">
              The DPG Design Visualizer is in development. Soon you will be able to move from blueprint to concept to finished environment before construction begins.
            </p>
          </div>
          <Button asChild className="h-14 rounded-none bg-accent px-8 text-xs font-bold uppercase text-accent-foreground hover:bg-accent/90 lg:justify-self-end">
            <Link to="/contact">
              Start your project <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </SiteShell>
  );
}
