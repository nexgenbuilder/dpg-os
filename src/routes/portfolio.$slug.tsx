import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Quote } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PageHero, SectionHeading, SiteShell } from "@/components/site-shell";
import { ProjectForm } from "@/components/project-form";
import { caseStudies, caseStudyBySlug } from "@/lib/case-studies";
import { ManagedImage } from "@/components/managed-image";

export const Route = createFileRoute("/portfolio/$slug")({
  staticData: { sitemap: true },
  head: ({ params }) => {
    const study = caseStudyBySlug[params.slug];
    if (!study) {
      return { meta: [{ title: "Project not found | DPG Outdoor Living" }, { name: "robots", content: "noindex" }] };
    }
    const title = `${study.title} | DPG Outdoor Living Case Study`;
    return {
      meta: [
        { title },
        { name: "description", content: study.summary },
        { property: "og:title", content: title },
        { property: "og:description", content: study.summary },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: CaseStudyPage,
});

function CaseStudyPage() {
  const { slug } = Route.useParams();
  const study = caseStudyBySlug[slug];
  const [stage, setStage] = useState(0);

  if (!study) {
    return (
      <SiteShell>
        <section className="section-shell pt-36 text-center">
          <h1 className="display text-5xl sm:text-7xl">PROJECT NOT FOUND.</h1>
          <p className="mx-auto mt-5 max-w-md text-sm leading-7 text-muted-foreground">
            This case study isn't available. Browse the full portfolio to see our completed work.
          </p>
          <Button asChild className="mt-9 h-14 rounded-none bg-accent px-8 text-xs font-bold uppercase text-accent-foreground hover:bg-accent/90">
            <Link to="/portfolio">
              View the portfolio <ArrowRight />
            </Link>
          </Button>
        </section>
      </SiteShell>
    );
  }

  const active = study.stages[stage]!;
  const others = caseStudies.filter((item) => item.slug !== study.slug);

  const sections = [
    { label: "The challenge", body: study.challenge },
    { label: "The design", body: study.design },
    { label: "The build", body: study.build },
    { label: "The result", body: study.result },
  ];

  return (
    <SiteShell>
      <PageHero
        eyebrow={`Case study · ${study.location}`}
        title={
          <>
            {study.title.split(" ")[0]}
            <br />
            <span className="text-accent">{study.title.split(" ").slice(1).join(" ").toUpperCase()}</span>
          </>
        }
        copy={study.summary}
        image={study.heroImage}
        imageAlt={study.heroAlt}
        placementKey={`project.${study.slug}.hero`}
      />

      <section className="border-b border-border bg-secondary">
        <div className="mx-auto grid max-w-[1500px] gap-8 px-5 py-12 sm:px-8 lg:grid-cols-4 lg:px-10">
          <div>
            <p className="eyebrow">Location</p>
            <p className="mt-3 text-sm">{study.location}</p>
          </div>
          <div>
            <p className="eyebrow">Scope</p>
            <p className="mt-3 text-sm leading-6">{study.scope.join(" · ")}</p>
          </div>
          <div>
            <p className="eyebrow">Timeline</p>
            <p className="mt-3 text-sm">{study.duration}</p>
          </div>
          <div className="grid grid-cols-3 gap-4">
            {study.highlights.map((item) => (
              <div key={item.label}>
                <p className="display text-2xl text-accent">{item.value}</p>
                <p className="mt-1 text-[10px] uppercase tracking-[.12em] text-muted-foreground">{item.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section-shell">
        <SectionHeading
          eyebrow="Project story"
          title={
            <>
              ONE PROPERTY.
              <br />
              <span className="text-muted-foreground">START TO FINISH.</span>
            </>
          }
        />
        <div className="mt-12 grid gap-8 lg:grid-cols-2">
          {sections.map((section) => (
            <article key={section.label} className="border border-border bg-card p-7 sm:p-9">
              <p className="eyebrow text-accent">{section.label}</p>
              <div className="mt-5 grid gap-4">
                {section.body.map((paragraph) => (
                  <p key={paragraph} className="text-sm leading-7 text-muted-foreground">
                    {paragraph}
                  </p>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-secondary py-20 sm:py-24">
        <div className="mx-auto max-w-[1500px] px-5 sm:px-8 lg:px-10">
          <SectionHeading
            eyebrow="Blueprint to finished space"
            title={
              <>
                SEE HOW IT
                <br />
                <span className="text-accent">CAME TOGETHER.</span>
              </>
            }
          />
          <div className="mt-10 flex gap-2 overflow-x-auto pb-3">
            {study.stages.map((item, index) => (
              <Button
                key={item.label}
                variant="outline"
                onClick={() => setStage(index)}
                className={`h-9 shrink-0 rounded-none px-4 text-[10px] uppercase ${index === stage ? "border-accent bg-accent text-accent-foreground" : "bg-transparent"}`}
              >
                {item.label}
              </Button>
            ))}
          </div>
          <figure className="mt-5 border border-border bg-card">
            <ManagedImage
              placementKey={`project.${study.slug}.stage.${stage + 1}`}
              fallback={active.image}
              fallbackAlt={`${study.title} — ${active.label}`}
              className="aspect-[16/10] w-full object-cover"
              loading="lazy"
            />
            <figcaption className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-4 text-xs uppercase tracking-[.12em] text-muted-foreground">
              <span className="bg-accent px-3 py-1 text-[10px] font-bold text-accent-foreground">{active.label}</span>
              {active.caption}
            </figcaption>
          </figure>
          <p className="mt-4 text-[10px] uppercase tracking-[.16em] text-muted-foreground">
            Presentation imagery pending final DPG project documentation.
          </p>
        </div>
      </section>

      <section className="section-shell">
        <p className="eyebrow">Finished details</p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {study.gallery.map((item, index) => (
            <ManagedImage
              key={item.alt}
              placementKey={`project.${study.slug}.gallery.${index + 1}`}
              fallback={item.image}
              fallbackAlt={item.alt}
              className="aspect-[4/3] w-full border border-border object-cover"
              loading="lazy"
            />
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-card py-20 sm:py-24">
        <div className="mx-auto max-w-3xl px-5 text-center sm:px-8">
          <Quote className="mx-auto size-8 text-accent" aria-hidden="true" />
          <blockquote className="display mt-7 text-3xl leading-[1.05] sm:text-5xl">"{study.testimonial.quote}"</blockquote>
          <p className="mt-7 text-xs uppercase tracking-[.14em]">{study.testimonial.detail}</p>
          <p className="mt-2 text-[10px] uppercase tracking-[.14em] text-muted-foreground">{study.testimonial.name}</p>
        </div>
      </section>

      <section className="section-shell">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h2 className="display text-4xl leading-[.95] sm:text-5xl">MORE PROJECTS</h2>
          <Link to="/portfolio" className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.16em] text-accent">
            <ArrowLeft className="size-4" aria-hidden="true" /> Back to portfolio
          </Link>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {others.map((item) => (
            <Link
              key={item.slug}
              to="/portfolio/$slug"
              params={{ slug: item.slug }}
              className="group grid overflow-hidden border border-border bg-card"
            >
              <div className="relative h-64 overflow-hidden">
                <ManagedImage
                  placementKey={`project.${item.slug}.hero`}
                  fallback={item.heroImage}
                  fallbackAlt={item.heroAlt}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                  loading="lazy"
                />
              </div>
              <div className="p-6">
                <h3 className="display text-3xl leading-[.95]">{item.title}</h3>
                <p className="mt-2 text-xs uppercase tracking-[.14em] text-muted-foreground">{item.location}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="border-t border-border bg-secondary py-20 sm:py-24">
        <div className="mx-auto max-w-[1500px] px-5 sm:px-8 lg:px-10">
          <SectionHeading
            eyebrow="Start your project"
            title={
              <>
                YOUR PROPERTY
                <br />
                <span className="text-accent">COULD BE NEXT.</span>
              </>
            }
          />
          <div className="mt-10">
            <ProjectForm />
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
