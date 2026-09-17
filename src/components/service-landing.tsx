import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, Quote } from "lucide-react";

import { PageHero, SectionHeading, SiteShell } from "@/components/site-shell";
import { ProjectForm } from "@/components/project-form";
import { Button } from "@/components/ui/button";
import { processSteps, projects } from "@/lib/site-content";
import type { ServicePage } from "@/lib/service-pages";
import { ManagedImage } from "@/components/managed-image";

export function ServiceLanding({ page }: { page: ServicePage }) {
  const featured = projects.slice(0, 2);

  return (
    <SiteShell>
      <PageHero
        eyebrow={page.eyebrow}
        title={
          <>
            {page.titleLines[0]}
            <br />
            {page.titleLines[1]}
            <br />
            <span className="text-accent">{page.titleLines[2]}</span>
          </>
        }
        copy={page.heroCopy}
        image={page.heroImage}
        imageAlt={page.heroAlt}
        placementKey={`${page.slug.slice(1)}.hero`}
      />

      {/* Overview */}
      <section className="section-shell">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <h2 className="display text-4xl leading-[.9] sm:text-6xl">{page.overviewTitle}</h2>
          <div className="space-y-5">
            {page.overview.map((paragraph) => (
              <p key={paragraph} className="text-sm leading-7 text-muted-foreground">
                {paragraph}
              </p>
            ))}
            <Link to="/contact" className="group inline-flex items-center gap-3 text-xs font-bold uppercase tracking-[0.16em] text-accent">
              Start your project
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* Benefits */}
      <section className="border-y border-border bg-secondary py-20 sm:py-24">
        <div className="mx-auto max-w-[1500px] px-5 sm:px-8 lg:px-10">
          <SectionHeading eyebrow="Why DPG" title={<>WHAT YOU GET.</>} />
          <div className="mt-10 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {page.benefits.map((benefit) => (
              <div key={benefit.title} data-motion data-motion-item className="kinetic-card border border-border bg-card p-6">
                <Check className="size-5 text-accent" strokeWidth={2} />
                <h3 className="display mt-5 text-2xl">{benefit.title}</h3>
                <p className="mt-3 text-sm leading-6 text-muted-foreground">{benefit.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Gallery */}
      <section className="section-shell">
        <SectionHeading eyebrow="Gallery" title={<>{page.name.toUpperCase()} IN PLACE.</>} copy="Presentation imagery pending final DPG photography." />
        <div className="mt-10 grid gap-2 lg:grid-cols-3">
          {page.gallery.map((item) => (
            <div key={item.alt} data-motion data-motion-item className="kinetic-card group overflow-hidden border border-border bg-card">
              <ManagedImage
                placementKey={`service.${page.slug.slice(1)}.gallery.${page.gallery.indexOf(item) + 1}`}
                fallback={item.image}
                fallbackAlt={item.alt}
                loading="lazy"
                className="aspect-[4/3] w-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
            </div>
          ))}
        </div>
      </section>

      {/* Materials */}
      <section className="border-y border-border bg-secondary py-20 sm:py-24">
        <div className="mx-auto max-w-[1500px] px-5 sm:px-8 lg:px-10">
          <SectionHeading eyebrow="Selections" title={<>{page.materialsTitle}</>} />
          <div className="mt-10 grid gap-2 sm:grid-cols-2">
            {page.materials.map((material, index) => (
              <div key={material.name} data-motion data-motion-item className="kinetic-card flex gap-5 border border-border bg-card p-6">
                <span className="display text-3xl text-accent/70">0{index + 1}</span>
                <div>
                  <h3 className="display text-2xl">{material.name}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{material.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Process */}
      <section className="section-shell">
        <SectionHeading
          eyebrow="How we build it"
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
            <div key={step.number} data-motion data-motion-item className="kinetic-card border border-border bg-card p-6">
              <span className="grid size-8 place-items-center rounded-full bg-accent text-[10px] font-bold text-accent-foreground">{step.number}</span>
              <h3 className="display mt-6 text-2xl">{step.title}</h3>
              <p className="mt-3 text-xs leading-5 text-muted-foreground">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Featured projects */}
      <section className="border-y border-border bg-secondary py-20 sm:py-24">
        <div className="mx-auto max-w-[1500px] px-5 sm:px-8 lg:px-10">
          <SectionHeading eyebrow="Featured projects" title={<>SELECTED WORK.</>} />
          <div className="mt-10 grid gap-2 lg:grid-cols-2">
            {featured.map((project) => (
              <Link
                key={project.title}
                to="/portfolio/$slug"
                params={{ slug: project.slug }}
                data-motion
                data-motion-item
                className="kinetic-card group overflow-hidden border border-border bg-card"
              >
                <div className="overflow-hidden">
                  <ManagedImage placementKey={`project.${project.slug}.hero`} fallback={project.image} fallbackAlt={project.title} loading="lazy" className="aspect-[16/10] w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                </div>
                <div className="p-7">
                  <h3 className="display text-3xl">{project.title}</h3>
                  <p className="mt-2 text-xs uppercase tracking-[.14em] text-muted-foreground">{project.location}</p>
                  <p className="mt-4 text-sm leading-6 text-muted-foreground">{project.summary}</p>
                  <span className="mt-5 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.16em] text-accent">
                    View case study <ArrowRight className="size-4" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
          <Button asChild variant="outline" className="mt-8 h-12 rounded-none bg-transparent px-6 text-xs font-bold uppercase">
            <Link to="/portfolio">
              View the portfolio <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>

      {/* FAQs */}
      <section className="section-shell">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]">
          <SectionHeading eyebrow="FAQs" title={<>GOOD QUESTIONS.</>} />
          <div className="grid gap-2">
            {page.faqs.map((faq) => (
              <details key={faq.question} className="group border border-border bg-card p-6">
                <summary className="cursor-pointer list-none text-sm font-bold uppercase tracking-[.08em] marker:hidden">
                  {faq.question}
                </summary>
                <p className="mt-4 text-sm leading-7 text-muted-foreground">{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonial */}
      <section className="border-y border-border bg-secondary py-20 sm:py-24">
        <div className="mx-auto max-w-[1100px] px-5 text-center sm:px-8">
          <Quote className="mx-auto size-8 text-accent" aria-hidden="true" />
          <blockquote className="display mt-8 text-3xl leading-[1.05] sm:text-5xl">“{page.testimonial.quote}”</blockquote>
          <p className="mt-8 text-[11px] uppercase tracking-[.16em] text-muted-foreground">
            {page.testimonial.city} · {page.testimonial.type}
          </p>
          <p className="mt-2 text-[10px] uppercase tracking-[.16em] text-muted-foreground">{page.testimonial.name}</p>
        </div>
      </section>

      {/* Start project */}
      <section className="section-shell">
        <div className="grid gap-12 lg:grid-cols-[.7fr_1.3fr] lg:gap-16">
          <div>
            <p className="eyebrow">Start your project</p>
            <h2 className="display mt-4 text-5xl leading-[.85] sm:text-6xl">
              READY TO TALK
              <br />
              <span className="text-accent">{page.name.toUpperCase()}?</span>
            </h2>
            <p className="mt-6 max-w-md text-sm leading-7 text-muted-foreground">
              Tell us about the property and what you are considering. We will bring the design, planning and craftsmanship together.
            </p>
          </div>
          <ProjectForm />
        </div>
      </section>
    </SiteShell>
  );
}
