import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, CircleDollarSign, Play, Sparkles, Star } from "lucide-react";

import heroImage from "@/assets/dpg-hero.jpg";
import drivewayImage from "@/assets/service-driveway.jpg";
import blackhawkImage from "@/assets/project-blackhawk.jpg";
import visualizerImage from "@/assets/dpg-visualizer.jpg";
import { BeforeAfter } from "@/components/before-after";
import { servicePages } from "@/lib/service-pages";
import { ProjectForm } from "@/components/project-form";
import { ArrowLink, SectionHeading, SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";
import {
  PHONE_DISPLAY,
  PHONE_HREF,
  metrics,
  portfolioFilters,
  principles,
  processSteps,
  projects,
  services,
} from "@/lib/site-content";
import { DraftingCompass, Phone } from "lucide-react";
import { HomeIntro } from "@/components/home-intro";
import { ManagedImage } from "@/components/managed-image";
import { AnimatedMetric } from "@/components/site-motion";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "DPG Outdoor Living | Bay Area Design & Build" },
      {
        name: "description",
        content:
          "Award-winning Bay Area outdoor living design and construction for pools, landscapes, pavers, kitchens, and complete backyard transformations.",
      },
      { property: "og:title", content: "DPG Outdoor Living | Dream. Design. Build." },
      {
        property: "og:description",
        content: "Exceptional outdoor environments, designed and built as one complete vision.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const [filter, setFilter] = useState("All");
  const filteredProjects = filter === "All" ? projects : projects.filter((project) => project.type === filter);

  return (
    <SiteShell>
      <HomeIntro />
      <section id="home" className="relative min-h-[760px] overflow-hidden pt-20 lg:min-h-[860px]">
        <ManagedImage placementKey="home.hero" fallback={heroImage} fallbackAlt="Modern Bay Area pool and outdoor kitchen at dusk" className="absolute inset-0 h-full w-full object-cover object-[66%_center] motion-safe:animate-[hero-drift_18s_ease-in-out_infinite_alternate]" width={1920} height={1088} fetchPriority="high" />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,var(--hero-overlay)_0%,var(--hero-overlay)_26%,var(--hero-clear)_72%),linear-gradient(0deg,var(--background)_0%,transparent_32%)]" />
        <div className="relative mx-auto flex min-h-[680px] max-w-[1500px] items-end px-5 pb-16 sm:px-8 lg:min-h-[780px] lg:items-center lg:px-10 lg:pb-0">
          <div className="home-hero-content max-w-3xl">
            <p className="eyebrow kinetic-eyebrow">Dream · Design · Build</p>
            <div className="kinetic-title-mask"><h1 className="display mt-5 text-[clamp(3.5rem,8vw,8.5rem)] leading-[.76]">
              OUTDOOR<br />LIVING<br />BEYOND<br /><span className="text-accent">EXPECTATIONS.</span>
            </h1></div>
            <p className="kinetic-copy mt-7 max-w-xl text-sm leading-6 text-foreground/85 sm:text-base">Award-winning Bay Area design-build contractor creating exceptional outdoor environments from concept through construction.</p>
            <div className="kinetic-actions mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild className="h-14 rounded-none bg-accent px-7 text-xs font-bold uppercase text-accent-foreground hover:bg-accent/90"><Link to="/contact">Start your project <ArrowRight /></Link></Button>
              <Button asChild variant="outline" className="h-14 rounded-none border-foreground/60 bg-background/20 px-7 text-xs font-bold uppercase backdrop-blur hover:bg-foreground hover:text-background"><Link to="/portfolio">Explore our work</Link></Button>
            </div>
          </div>
          <div className="scroll-cue" aria-hidden="true"><span /><small>Scroll</small></div>
          <div className="absolute bottom-16 right-10 hidden border-l-2 border-accent pl-6 xl:block"><p className="display text-2xl leading-tight tracking-[.18em]">SPACES<br />PEOPLE<br />LOVE</p></div>
        </div>
      </section>

      <section aria-label="Company achievements" className="border-y border-border bg-secondary">
        <div className="mx-auto grid max-w-[1500px] grid-cols-2 px-4 sm:px-8 lg:grid-cols-5 lg:px-10">
          {metrics.map(({ value, label, icon: Icon }, index) => (
             <div key={label} data-motion data-motion-item className={`metric-item flex min-h-28 items-center gap-3 border-border px-3 py-5 sm:px-5 ${index < 4 ? "border-r" : ""} ${index === 4 ? "col-span-2 border-t lg:col-span-1 lg:border-t-0" : ""}`}>
              <Icon className="size-6 shrink-0 text-accent" strokeWidth={1.5} />
               <div><p className="display text-2xl leading-none sm:text-3xl"><AnimatedMetric value={value} /></p><p className="mt-2 text-[9px] uppercase text-muted-foreground sm:text-[10px]">{label}</p></div>
            </div>
          ))}
        </div>
      </section>

      <section id="services" className="section-shell">
        <SectionHeading eyebrow="Complete outdoor living solutions" title={<>WE DON'T JUST BUILD LANDSCAPES.<br /><span className="text-muted-foreground">WE BUILD OUTDOOR LIVING.</span></>} copy="From driveways and landscaping to pools, patios, outdoor kitchens and more—we design and build outdoor spaces that add value, beauty and a better way of living." />
        <div className="mt-12 grid grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-7">
          {services.map(({ name, description, image, icon: Icon }) => {
            const servicePage = servicePages.find((item) => item.name === name);
            return (
              <Link key={name} to={servicePage ? servicePage.slug : "/services"} data-motion data-motion-item className="kinetic-card group overflow-hidden border border-border bg-card">
                <div className="aspect-[4/3] overflow-hidden"><ManagedImage placementKey={`service.${servicePage?.slug.slice(1) ?? name.toLowerCase().replaceAll(" ", "-")}.card`} fallback={image} fallbackAlt={`${name} by DPG Outdoor Living`} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" width={1200} height={912} loading="lazy" /></div>
                <div className="min-h-44 p-4"><Icon className="size-6 text-accent" strokeWidth={1.5} /><h3 className="display mt-6 text-xl">{name}</h3><p className="mt-2 text-xs leading-5 text-muted-foreground">{description}</p><span className="mt-5 grid size-7 place-items-center rounded-full border border-accent text-accent transition-transform group-hover:translate-x-1"><ArrowRight className="size-3" /></span></div>
              </Link>
            );
          })}
        </div>
        <div className="mt-10"><ArrowLink to="/services">View all services</ArrowLink></div>
      </section>

      <section className="border-y border-border bg-secondary py-20 sm:py-28">
        <div className="mx-auto grid max-w-[1500px] gap-10 px-5 sm:px-8 lg:grid-cols-[.55fr_1.45fr] lg:items-center lg:px-10">
          <div><p className="eyebrow">Featured project</p><h2 className="display mt-4 text-5xl leading-[.88] sm:text-6xl">FROM PROPERTY<br /><span className="text-muted-foreground">TO DESTINATION.</span></h2><p className="mt-6 max-w-md text-sm leading-7 text-muted-foreground">A complete outdoor transformation featuring a custom pool, patio, outdoor kitchen and landscape design in Danville, California.</p><div className="mt-7"><Link to="/portfolio/$slug" params={{ slug: "danville-transformation" }} className="group inline-flex items-center gap-3 text-xs font-bold uppercase tracking-[0.16em] text-accent">View project<ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" /></Link></div></div>
          <BeforeAfter />
        </div>
      </section>

      <section id="about" className="section-shell relative">
        <div className="absolute inset-0 blueprint-grid opacity-20" />
        <div className="relative">
          <SectionHeading eyebrow="The DPG difference" title={<>MORE THAN A CONTRACTOR.<br /><span className="text-muted-foreground">A BETTER WAY TO BUILD.</span></>} copy="We combine innovative design, premium materials and expert craftsmanship to create outdoor spaces that elevate how you live." />
          <div className="mt-12 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
            {principles.map(({ label, icon: Icon }) => <div key={label} data-motion data-motion-item className="kinetic-card border border-border bg-card/70 p-5 text-center"><Icon className="mx-auto size-7 text-accent" strokeWidth={1.5} /><p className="mt-5 text-[11px] font-bold uppercase leading-5">{label}</p></div>)}
          </div>
        </div>
      </section>

      <section id="portfolio" className="border-y border-border bg-secondary py-20 sm:py-28">
        <div className="mx-auto max-w-[1500px] px-5 sm:px-8 lg:px-10">
          <SectionHeading eyebrow="Selected work" title={<>BUILT TO BE <span className="text-accent">EXPERIENCED.</span></>} copy="Explore a curated selection of spaces shaped around how our clients want to live." />
          <div className="mt-9 flex gap-2 overflow-x-auto pb-3">
            {portfolioFilters.map((item) => <Button key={item} variant="outline" onClick={() => setFilter(item)} className={`h-9 shrink-0 rounded-none px-4 text-[10px] uppercase ${filter === item ? "border-accent bg-accent text-accent-foreground" : "bg-transparent"}`}>{item}</Button>)}
          </div>
          <div className="mt-5 grid gap-4 lg:grid-cols-12">
            {filteredProjects.length ? filteredProjects.map((project, index) => (
              <article key={project.title} data-motion data-motion-item className={`kinetic-card group relative min-h-[420px] overflow-hidden border border-border ${index === 0 ? "lg:col-span-7" : "lg:col-span-5"}`}>
                <ManagedImage placementKey={`project.${project.slug}.hero`} fallback={project.image} fallbackAlt={project.title} className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" width={1600} height={1008} loading="lazy" />
                <div className="absolute inset-0 bg-[linear-gradient(0deg,var(--background)_0%,transparent_65%)]" />
                <div className="absolute inset-x-0 bottom-0 p-6"><span className="display text-4xl text-accent/70">0{index + 1}</span><h3 className="display mt-2 text-3xl">{project.title}</h3><p className="mt-2 text-xs uppercase text-muted-foreground">{project.tags}</p><div className="mt-5"><Link to="/portfolio/$slug" params={{ slug: project.slug }} className="group/link inline-flex items-center gap-3 text-xs font-bold uppercase tracking-[0.16em] text-accent">Explore project<ArrowRight className="size-4 transition-transform group-hover/link:translate-x-1" aria-hidden="true" /></Link></div></div>
              </article>
            )) : <div className="col-span-12 border border-border p-12 text-center text-muted-foreground">More {filter.toLowerCase()} projects are being prepared for the full portfolio.</div>}
          </div>
          <div className="mt-10"><ArrowLink to="/portfolio">View the full portfolio</ArrowLink></div>
        </div>
      </section>

      <section id="process" className="section-shell">
        <SectionHeading eyebrow="The DPG process" title={<>ONE VISION.<br /><span className="text-muted-foreground">FROM DESIGN TO COMPLETION.</span></>} copy="A proven design-build process that delivers exceptional results from the first conversation through final walkthrough." />
        <div className="process-rail relative mt-14 grid gap-0 border-y border-border lg:grid-cols-5" data-motion>
          <div className="process-line absolute left-0 right-0 top-[31px] hidden h-px bg-accent lg:block" />
          {processSteps.map((item, index) => <div key={item.number} style={{ "--stage-delay": `${index * 120}ms` } as React.CSSProperties} className="process-stage relative grid grid-cols-[44px_1fr] gap-4 border-b border-border py-6 last:border-b-0 lg:block lg:border-b-0 lg:border-r lg:px-5 lg:py-0 lg:last:border-r-0"><span className="relative z-10 grid size-8 place-items-center rounded-full bg-accent text-[10px] font-bold text-accent-foreground">{item.number}</span><div className="lg:mt-7"><h3 className="display text-2xl">{item.title}</h3><p className="mt-3 whitespace-pre-line text-xs leading-5 text-muted-foreground">{item.details}</p></div></div>)}
        </div>
        <div className="mt-10"><ArrowLink to="/process">Explore our process</ArrowLink></div>
      </section>

      <section className="relative min-h-[680px] overflow-hidden border-y border-border">
        <ManagedImage placementKey="home.visualizer" fallback={visualizerImage} fallbackAlt="Landscape blueprint transitioning into a finished outdoor environment" className="absolute inset-0 h-full w-full object-cover" width={1600} height={912} loading="lazy" />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,var(--background)_0%,var(--hero-overlay)_38%,transparent_78%)]" />
        <div className="relative mx-auto flex min-h-[680px] max-w-[1500px] items-end px-5 py-16 sm:px-8 lg:items-center lg:px-10">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-2 border border-accent bg-accent/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-accent"><Sparkles className="size-3" aria-hidden="true" /> Coming soon</span>
            <h2 className="display mt-5 text-6xl leading-[.85] sm:text-8xl">SEE IT<br /><span className="text-accent">BEFORE</span><br />WE BUILD IT.</h2>
            <p className="mt-6 max-w-md text-sm leading-7 text-foreground/80">The DPG Design Visualizer is in development. Soon you'll be able to explore your outdoor living concept before construction begins—from first blueprint line to finished environment.</p>
            <div className="mt-8 inline-flex h-12 items-center gap-2 border border-foreground/30 px-6 text-[10px] font-bold uppercase tracking-[0.16em] text-foreground/70"><Play className="size-4" aria-hidden="true" /> Launching soon</div>
          </div>
        </div>
      </section>

      <section className="border-y border-border bg-secondary">
        <div className="mx-auto grid max-w-[1500px] lg:grid-cols-2">
          <div className="relative min-h-[520px] overflow-hidden"><ManagedImage placementKey="home.story" fallback={drivewayImage} fallbackAlt="Established DPG craftsmanship at a finished Bay Area residence" className="absolute inset-0 h-full w-full object-cover grayscale-[30%]" width={1200} height={912} loading="lazy" /><div className="absolute inset-0 bg-[linear-gradient(0deg,var(--background)_0%,transparent_65%)]" /><div className="absolute bottom-8 left-6 border-l-2 border-accent pl-5"><p className="display text-3xl">THREE DECADES<br />OF BUILDING DIFFERENTLY.</p></div></div>
          <div className="flex flex-col justify-center p-7 sm:p-12 lg:p-16"><p className="eyebrow">Built on experience</p><h2 className="display mt-4 text-5xl leading-[.9] sm:text-7xl">ROOTED IN THE BAY AREA.<br /><span className="text-muted-foreground">BUILT FOR WHAT'S NEXT.</span></h2><p className="mt-7 max-w-xl text-sm leading-7 text-muted-foreground">DPG Outdoor Living brings design, planning and construction together under one roof. The result is a more thoughtful process and an outdoor environment built around how you want to live.</p><div className="mt-8"><ArrowLink to="/about">The DPG story</ArrowLink></div><p className="mt-8 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Presentation portrait to be replaced with approved founder photography.</p></div>
        </div>
      </section>

      <section className="relative min-h-[650px] overflow-hidden">
        <ManagedImage placementKey="home.testimonial" fallback={blackhawkImage} fallbackAlt="Completed Blackhawk outdoor living project" className="absolute inset-0 h-full w-full object-cover" width={1600} height={1008} loading="lazy" />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,var(--background)_0%,var(--hero-overlay)_55%,transparent_100%)]" />
        <div className="relative mx-auto flex min-h-[650px] max-w-[1500px] items-center px-5 sm:px-8 lg:px-10"><div className="max-w-2xl"><p className="eyebrow">Built for people. Remembered for the experience.</p><div className="mt-7 flex gap-1 text-accent">{[1,2,3,4,5].map((item) => <Star key={item} className="size-4 fill-current" />)}</div><blockquote className="display mt-7 text-4xl leading-[1.03] sm:text-6xl">“EXCEPTIONAL WORK, FROM THE FIRST CONVERSATION TO THE FINAL WALKTHROUGH.”</blockquote><p className="mt-8 text-xs uppercase text-muted-foreground">Homeowner · Danville, California · Complete Outdoor Living</p></div></div>
      </section>

      <section id="financing" className="border-y border-border bg-accent text-accent-foreground">
        <div className="mx-auto grid max-w-[1500px] gap-8 px-5 py-14 sm:px-8 lg:grid-cols-[1fr_auto] lg:items-center lg:px-10">
          <div><p className="text-[10px] font-bold uppercase tracking-[.18em]">Financing available</p><h2 className="display mt-3 text-5xl leading-none sm:text-7xl">BUILD NOW. ENJOY IT SOONER.</h2><p className="mt-4 max-w-2xl text-sm opacity-80">Flexible financing options can help bring the complete vision within reach.</p></div>
          <Button asChild variant="outline" className="h-14 rounded-none border-accent-foreground bg-transparent px-7 text-xs uppercase text-accent-foreground hover:bg-accent-foreground hover:text-accent"><Link to="/financing"><CircleDollarSign /> Explore financing</Link></Button>
        </div>
      </section>

      <section id="start-project" className="section-shell">
        <div className="grid gap-12 lg:grid-cols-[.7fr_1.3fr] lg:gap-16">
          <div><p className="eyebrow">Start your project</p><h2 className="display mt-4 text-6xl leading-[.83] sm:text-8xl">LET'S BUILD<br />SOMETHING<br /><span className="text-accent">EXTRAORDINARY.</span></h2><p className="mt-7 max-w-md text-sm leading-7 text-muted-foreground">Tell us where you are and where you want to go. We'll bring the design, planning and craftsmanship together.</p><div className="mt-8 space-y-4 border-t border-border pt-6 text-xs uppercase"><a href={PHONE_HREF} className="flex items-center gap-3"><Phone className="size-4 text-accent" />{PHONE_DISPLAY}</a><p className="flex items-center gap-3"><DraftingCompass className="size-4 text-accent" />Bay Area, California</p></div></div>
          <ProjectForm />
        </div>
      </section>
    </SiteShell>
  );
}
