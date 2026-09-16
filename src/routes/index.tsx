import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Award,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Compass,
  DraftingCompass,
  Hammer,
  HardHat,
  Home,
  Landmark,
  Layers3,
  Leaf,
  Menu,
  Phone,
  Play,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  Waves,
  X,
} from "lucide-react";

import logoAsset from "@/assets/dpg-logo.png.asset.json";
import heroImage from "@/assets/dpg-hero.jpg";
import drivewayImage from "@/assets/service-driveway.jpg";
import landscapeImage from "@/assets/service-landscape.jpg";
import kitchenImage from "@/assets/service-kitchen.jpg";
import poolImage from "@/assets/service-pool.jpg";
import beforeImage from "@/assets/transformation-before.jpg";
import afterImage from "@/assets/transformation-after.jpg";
import blackhawkImage from "@/assets/project-blackhawk.jpg";
import lafayetteImage from "@/assets/project-lafayette.jpg";
import visualizerImage from "@/assets/dpg-visualizer.jpg";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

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

const navItems = ["Services", "Portfolio", "Process", "About", "Financing"];

const metrics = [
  { value: "30+", label: "Years of Experience", icon: Award },
  { value: "3,500+", label: "Projects Completed", icon: Users },
  { value: "28 MILLION", label: "Pavers Installed", icon: Layers3 },
  { value: "99%", label: "Client Satisfaction", icon: Star },
  { value: "AWARD WINNING", label: "Design & Construction", icon: ShieldCheck },
];

const services = [
  { name: "Driveways", description: "Durable. Beautiful. Built to last.", image: drivewayImage, icon: Layers3 },
  { name: "Landscape Design", description: "Inspired spaces for every property.", image: landscapeImage, icon: Leaf },
  { name: "Patios & Pool Decks", description: "Expand your living space outdoors.", image: kitchenImage, icon: Landmark },
  { name: "Pools", description: "Custom pools built for your lifestyle.", image: poolImage, icon: Waves },
  { name: "Outdoor Kitchens", description: "Cook. Entertain. Create memories.", image: kitchenImage, icon: Building2 },
  { name: "Pergolas & Structures", description: "Shade. Style. Function.", image: lafayetteImage, icon: Home },
];

const principles = [
  { label: "Award-Winning Craftsmanship", icon: Award },
  { label: "Premium Materials", icon: Sparkles },
  { label: "Design + Build Under One Roof", icon: Home },
  { label: "Industry-Leading Warranties", icon: ShieldCheck },
  { label: "30+ Years Experience", icon: Users },
  { label: "Proven Process", icon: Compass },
];

const projects = [
  { title: "Blackhawk Residence", type: "Pools", tags: "Pool · Pavers · Outdoor Kitchen", image: blackhawkImage },
  { title: "Danville Transformation", type: "Landscapes", tags: "Landscape · Pool · Lighting", image: afterImage },
  { title: "Lafayette Retreat", type: "Patios", tags: "Patio · Pergola · Landscape", image: lafayetteImage },
];

const process = [
  { number: "01", title: "Discover", details: "Goals · Budget\nSite evaluation" },
  { number: "02", title: "Design", details: "Plans · Materials\nVisualization" },
  { number: "03", title: "Plan", details: "Scope · Budget\nScheduling" },
  { number: "04", title: "Build", details: "Expert installation\nProject management" },
  { number: "05", title: "Deliver", details: "Final walkthrough\nOngoing support" },
];

const articles = [
  { category: "Materials", title: "Choosing the Right Pavers", read: "6 min read" },
  { category: "Planning", title: "What Does an Outdoor Living Project Cost?", read: "8 min read" },
  { category: "Design", title: "Pool Design Fundamentals", read: "5 min read" },
];

function ArrowLink({ children, href = "#start-project" }: { children: React.ReactNode; href?: string }) {
  return (
    <a href={href} className="group inline-flex items-center gap-3 text-xs font-bold uppercase tracking-[0.16em] text-accent">
      {children}
      <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
    </a>
  );
}

function SectionHeading({ eyebrow, title, copy }: { eyebrow: string; title: React.ReactNode; copy?: string }) {
  return (
    <div className="grid gap-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,.6fr)] lg:items-end">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="display mt-3 max-w-4xl text-4xl leading-[.9] sm:text-6xl lg:text-7xl">{title}</h2>
      </div>
      {copy ? <p className="max-w-lg text-sm leading-7 text-muted-foreground lg:pb-1">{copy}</p> : null}
    </div>
  );
}

function BeforeAfter() {
  const [position, setPosition] = useState(50);
  return (
    <div className="relative aspect-[16/10] overflow-hidden border border-border bg-card lg:aspect-[16/8]">
      <img src={beforeImage} alt="Backyard before the DPG transformation" className="absolute inset-0 h-full w-full object-cover" width={1408} height={912} loading="lazy" />
      <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}>
        <img src={afterImage} alt="Completed backyard transformation with pool and outdoor kitchen" className="absolute inset-0 h-full w-full object-cover" width={1408} height={912} loading="lazy" />
      </div>
      <div className="absolute inset-y-0 w-px bg-foreground" style={{ left: `${position}%` }}>
        <div className="absolute left-1/2 top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 grid-cols-2 place-items-center rounded-full border border-foreground/60 bg-background text-foreground shadow-2xl">
          <ChevronLeft className="size-4" /><ChevronRight className="size-4" />
        </div>
      </div>
      <span className="absolute bottom-4 left-4 bg-background/90 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.18em]">After</span>
      <span className="absolute bottom-4 right-4 bg-background/90 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.18em]">Before</span>
      <input
        aria-label="Compare before and after project images"
        type="range"
        min="0"
        max="100"
        value={position}
        onChange={(event) => setPosition(Number(event.target.value))}
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}

function ProjectForm() {
  const [step, setStep] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [complete, setComplete] = useState(false);
  const choices = ["Pool", "Driveway", "Landscape", "Patio", "Outdoor Kitchen", "Pergola", "Complete Outdoor Living", "Other"];

  if (complete) {
    return (
      <div className="grid min-h-[390px] place-items-center border border-border bg-card p-8 text-center">
        <div>
          <span className="mx-auto grid size-16 place-items-center rounded-full bg-accent text-accent-foreground"><Check className="size-7" /></span>
          <p className="eyebrow mt-8">Project brief received</p>
          <h3 className="display mt-3 text-4xl sm:text-5xl">LET'S BUILD SOMETHING GREAT.</h3>
          <p className="mx-auto mt-4 max-w-md text-sm leading-7 text-muted-foreground">This presentation demonstrates the complete intake experience. No information has been saved or sent.</p>
          <Button onClick={() => { setComplete(false); setStep(1); setSelected([]); }} variant="outline" className="mt-8 h-12 rounded-none px-7 uppercase">Start another brief</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="border border-border bg-card">
      <div className="grid grid-cols-4 border-b border-border">
        {[1, 2, 3, 4].map((item) => (
          <div key={item} className={`h-1 ${item <= step ? "bg-accent" : "bg-muted"}`} />
        ))}
      </div>
      <div className="p-5 sm:p-8 lg:p-10">
        <div className="mb-9 flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Step {step} of 4</p>
            <h3 className="display mt-2 text-3xl sm:text-4xl">{step === 1 ? "WHAT ARE YOU CONSIDERING?" : step === 2 ? "TELL US ABOUT THE PROPERTY." : step === 3 ? "SHAPE THE PROJECT." : "HOW SHOULD WE REACH YOU?"}</h3>
          </div>
          <span className="display text-4xl text-border">0{step}</span>
        </div>

        {step === 1 ? (
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {choices.map((choice) => {
              const active = selected.includes(choice);
              return (
                <Button key={choice} type="button" variant="outline" onClick={() => setSelected((items) => active ? items.filter((item) => item !== choice) : [...items, choice])} className={`h-20 whitespace-normal rounded-none border-border px-3 text-left text-xs uppercase ${active ? "border-accent bg-accent text-accent-foreground hover:bg-accent/90" : "bg-secondary hover:border-accent"}`}>
                  {active ? <Check className="size-4" /> : <span className="size-4 rounded-full border border-muted-foreground" />}{choice}
                </Button>
              );
            })}
          </div>
        ) : step === 2 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input aria-label="Property address" placeholder="PROPERTY ADDRESS" className="h-14 rounded-none bg-secondary px-5" />
            <select aria-label="Property type" className="h-14 border border-input bg-secondary px-5 text-sm text-muted-foreground"><option>PROPERTY TYPE</option><option>Single-family home</option><option>Estate</option><option>Commercial</option></select>
            <select aria-label="Construction status" className="h-14 border border-input bg-secondary px-5 text-sm text-muted-foreground sm:col-span-2"><option>EXISTING OR NEW CONSTRUCTION?</option><option>Existing property</option><option>New construction</option></select>
          </div>
        ) : step === 3 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <select aria-label="Budget range" className="h-14 border border-input bg-secondary px-5 text-sm text-muted-foreground"><option>BUDGET RANGE</option><option>$50K–$100K</option><option>$100K–$250K</option><option>$250K+</option></select>
            <select aria-label="Desired start" className="h-14 border border-input bg-secondary px-5 text-sm text-muted-foreground"><option>DESIRED START</option><option>Within 3 months</option><option>3–6 months</option><option>6–12 months</option></select>
            <Textarea aria-label="Project description" placeholder="TELL US ABOUT YOUR VISION" className="min-h-32 rounded-none bg-secondary p-5 sm:col-span-2" />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input aria-label="Name" placeholder="NAME" className="h-14 rounded-none bg-secondary px-5" />
            <Input aria-label="Phone" placeholder="PHONE" type="tel" className="h-14 rounded-none bg-secondary px-5" />
            <Input aria-label="Email" placeholder="EMAIL" type="email" className="h-14 rounded-none bg-secondary px-5" />
            <select aria-label="Preferred contact method" className="h-14 border border-input bg-secondary px-5 text-sm text-muted-foreground"><option>PREFERRED CONTACT METHOD</option><option>Phone</option><option>Email</option><option>Text</option></select>
          </div>
        )}

        <div className="mt-8 flex justify-between gap-3">
          <Button type="button" variant="ghost" disabled={step === 1} onClick={() => setStep((value) => Math.max(1, value - 1))} className="h-12 rounded-none uppercase">Back</Button>
          <Button type="button" disabled={step === 1 && selected.length === 0} onClick={() => step < 4 ? setStep((value) => value + 1) : setComplete(true)} className="h-12 rounded-none bg-accent px-7 text-xs font-bold uppercase text-accent-foreground hover:bg-accent/90">
            {step === 4 ? "Start my project" : "Continue"}<ArrowRight />
          </Button>
        </div>
      </div>
    </div>
  );
}

function Index() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [filter, setFilter] = useState("All");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 30);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const filteredProjects = filter === "All" ? projects : projects.filter((project) => project.type === filter);

  return (
    <div className="min-h-screen overflow-x-hidden bg-background pb-16 text-foreground lg:pb-0">
      <header className={`fixed inset-x-0 top-0 z-50 border-b border-border/70 bg-background/95 backdrop-blur-md transition-all ${scrolled ? "h-16" : "h-20"}`}>
        <div className="mx-auto grid h-full max-w-[1500px] grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 sm:px-8 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:px-10">
          <a href="#home" aria-label="DPG Outdoor Living home" className="min-w-0">
            <img src={logoAsset.url} alt="DPG Outdoor Living" className={`w-auto transition-all ${scrolled ? "h-9" : "h-11"}`} />
          </a>
          <nav aria-label="Primary navigation" className="hidden items-center justify-center gap-5 xl:flex">
            {navItems.map((item) => <a key={item} href={`#${item.toLowerCase().replaceAll(" ", "-")}`} className="nav-link">{item}</a>)}
          </nav>
          <div className="hidden items-center gap-5 lg:flex">
            <a href="tel:+19252395645" className="flex items-center gap-2 text-xs font-bold"><Phone className="size-4 text-accent" />(925) 239-5645</a>
            <Button asChild className="h-11 rounded-none bg-accent px-5 text-xs font-bold uppercase text-accent-foreground hover:bg-accent/90"><a href="#start-project">Start your project <ArrowRight /></a></Button>
          </div>
          <Button aria-label={menuOpen ? "Close menu" : "Open menu"} variant="ghost" size="icon" className="rounded-none lg:hidden" onClick={() => setMenuOpen((open) => !open)}>{menuOpen ? <X /> : <Menu />}</Button>
        </div>
        {menuOpen ? (
          <nav className="absolute inset-x-0 top-full border-b border-border bg-background p-5 lg:hidden">
            <div className="grid gap-1">{navItems.map((item) => <a key={item} href={`#${item.toLowerCase().replaceAll(" ", "-")}`} onClick={() => setMenuOpen(false)} className="border-b border-border px-2 py-4 text-sm font-bold uppercase">{item}</a>)}</div>
            <Button asChild className="mt-5 h-12 w-full rounded-none bg-accent text-accent-foreground"><a href="#start-project" onClick={() => setMenuOpen(false)}>Start your project <ArrowRight /></a></Button>
          </nav>
        ) : null}
      </header>

      <main>
        <section id="home" className="relative min-h-[760px] overflow-hidden pt-20 lg:min-h-[860px]">
          <img src={heroImage} alt="Modern Bay Area pool and outdoor kitchen at dusk" className="absolute inset-0 h-full w-full object-cover object-[66%_center] motion-safe:animate-[hero-drift_18s_ease-in-out_infinite_alternate]" width={1920} height={1088} fetchPriority="high" />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,var(--hero-overlay)_0%,var(--hero-overlay)_26%,var(--hero-clear)_72%),linear-gradient(0deg,var(--background)_0%,transparent_32%)]" />
          <div className="relative mx-auto flex min-h-[680px] max-w-[1500px] items-end px-5 pb-16 sm:px-8 lg:min-h-[780px] lg:items-center lg:px-10 lg:pb-0">
            <div className="max-w-3xl animate-fade-in">
              <p className="eyebrow">Dream · Design · Build</p>
              <h1 className="display mt-5 text-[clamp(3.5rem,8vw,8.5rem)] leading-[.76]">
                OUTDOOR<br />LIVING<br />BEYOND<br /><span className="text-accent">EXPECTATIONS.</span>
              </h1>
              <p className="mt-7 max-w-xl text-sm leading-6 text-foreground/85 sm:text-base">Award-winning Bay Area design-build contractor creating exceptional outdoor environments from concept through construction.</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button asChild className="h-14 rounded-none bg-accent px-7 text-xs font-bold uppercase text-accent-foreground hover:bg-accent/90"><a href="#start-project">Start your project <ArrowRight /></a></Button>
                <Button asChild variant="outline" className="h-14 rounded-none border-foreground/60 bg-background/20 px-7 text-xs font-bold uppercase backdrop-blur hover:bg-foreground hover:text-background"><a href="#portfolio">Explore our work</a></Button>
              </div>
            </div>
            <div className="absolute bottom-16 right-10 hidden border-l-2 border-accent pl-6 xl:block"><p className="display text-2xl leading-tight tracking-[.18em]">SPACES<br />PEOPLE<br />LOVE</p></div>
          </div>
        </section>

        <section aria-label="Company achievements" className="border-y border-border bg-secondary">
          <div className="mx-auto grid max-w-[1500px] grid-cols-2 px-4 sm:px-8 lg:grid-cols-5 lg:px-10">
            {metrics.map(({ value, label, icon: Icon }, index) => (
              <div key={label} className={`flex min-h-28 items-center gap-3 border-border px-3 py-5 sm:px-5 ${index < 4 ? "border-r" : ""} ${index === 4 ? "col-span-2 border-t lg:col-span-1 lg:border-t-0" : ""}`}>
                <Icon className="size-6 shrink-0 text-accent" strokeWidth={1.5} />
                <div><p className="display text-2xl leading-none sm:text-3xl">{value}</p><p className="mt-2 text-[9px] uppercase text-muted-foreground sm:text-[10px]">{label}</p></div>
              </div>
            ))}
          </div>
        </section>

        <section id="services" className="section-shell">
          <SectionHeading eyebrow="Complete outdoor living solutions" title={<>WE DON'T JUST BUILD LANDSCAPES.<br /><span className="text-muted-foreground">WE BUILD OUTDOOR LIVING.</span></>} copy="From driveways and landscaping to pools, patios, outdoor kitchens and more—we design and build outdoor spaces that add value, beauty and a better way of living." />
          <div className="mt-12 grid grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-6">
            {services.map(({ name, description, image, icon: Icon }) => (
              <article key={name} className="group overflow-hidden border border-border bg-card">
                <div className="aspect-[4/3] overflow-hidden"><img src={image} alt={`${name} by DPG Outdoor Living`} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" width={1200} height={912} loading="lazy" /></div>
                <div className="min-h-44 p-4"><Icon className="size-6 text-accent" strokeWidth={1.5} /><h3 className="display mt-6 text-xl">{name}</h3><p className="mt-2 text-xs leading-5 text-muted-foreground">{description}</p><span className="mt-5 grid size-7 place-items-center rounded-full border border-accent text-accent"><ArrowRight className="size-3" /></span></div>
              </article>
            ))}
          </div>
        </section>

        <section className="border-y border-border bg-secondary py-20 sm:py-28">
          <div className="mx-auto grid max-w-[1500px] gap-10 px-5 sm:px-8 lg:grid-cols-[.55fr_1.45fr] lg:items-center lg:px-10">
            <div><p className="eyebrow">Featured project</p><h2 className="display mt-4 text-5xl leading-[.88] sm:text-6xl">FROM PROPERTY<br /><span className="text-muted-foreground">TO DESTINATION.</span></h2><p className="mt-6 max-w-md text-sm leading-7 text-muted-foreground">A complete outdoor transformation featuring a custom pool, patio, outdoor kitchen and landscape design in Danville, California.</p><div className="mt-7"><ArrowLink>View project</ArrowLink></div></div>
            <BeforeAfter />
          </div>
        </section>

        <section id="about" className="section-shell relative">
          <div className="absolute inset-0 blueprint-grid opacity-20" />
          <div className="relative">
            <SectionHeading eyebrow="The DPG difference" title={<>MORE THAN A CONTRACTOR.<br /><span className="text-muted-foreground">A BETTER WAY TO BUILD.</span></>} copy="We combine innovative design, premium materials and expert craftsmanship to create outdoor spaces that elevate how you live." />
            <div className="mt-12 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
              {principles.map(({ label, icon: Icon }) => <div key={label} className="border border-border bg-card/70 p-5 text-center"><Icon className="mx-auto size-7 text-accent" strokeWidth={1.5} /><p className="mt-5 text-[11px] font-bold uppercase leading-5">{label}</p></div>)}
            </div>
          </div>
        </section>

        <section id="portfolio" className="border-y border-border bg-secondary py-20 sm:py-28">
          <div className="mx-auto max-w-[1500px] px-5 sm:px-8 lg:px-10">
            <SectionHeading eyebrow="Selected work" title={<>BUILT TO BE <span className="text-accent">EXPERIENCED.</span></>} copy="Explore a curated selection of spaces shaped around how our clients want to live." />
            <div className="mt-9 flex gap-2 overflow-x-auto pb-3">
              {["All", "Pools", "Driveways", "Landscapes", "Patios", "Outdoor Kitchens"].map((item) => <Button key={item} variant="outline" onClick={() => setFilter(item)} className={`h-9 shrink-0 rounded-none px-4 text-[10px] uppercase ${filter === item ? "border-accent bg-accent text-accent-foreground" : "bg-transparent"}`}>{item}</Button>)}
            </div>
            <div className="mt-5 grid gap-4 lg:grid-cols-12">
              {filteredProjects.length ? filteredProjects.map((project, index) => (
                <article key={project.title} className={`group relative min-h-[420px] overflow-hidden border border-border ${index === 0 ? "lg:col-span-7" : "lg:col-span-5"}`}>
                  <img src={project.image} alt={project.title} className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" width={1600} height={1008} loading="lazy" />
                  <div className="absolute inset-0 bg-[linear-gradient(0deg,var(--background)_0%,transparent_65%)]" />
                  <div className="absolute inset-x-0 bottom-0 p-6"><span className="display text-4xl text-accent/70">0{index + 1}</span><h3 className="display mt-2 text-3xl">{project.title}</h3><p className="mt-2 text-xs uppercase text-muted-foreground">{project.tags}</p><div className="mt-5"><ArrowLink>Explore project</ArrowLink></div></div>
                </article>
              )) : <div className="col-span-12 border border-border p-12 text-center text-muted-foreground">More {filter.toLowerCase()} projects are being prepared for the full portfolio.</div>}
            </div>
          </div>
        </section>

        <section id="process" className="section-shell">
          <SectionHeading eyebrow="The DPG process" title={<>ONE VISION.<br /><span className="text-muted-foreground">FROM DESIGN TO COMPLETION.</span></>} copy="A proven design-build process that delivers exceptional results from the first conversation through final walkthrough." />
          <div className="relative mt-14 grid gap-0 border-y border-border lg:grid-cols-5">
            <div className="absolute left-0 right-0 top-[31px] hidden h-px bg-border lg:block" />
            {process.map((item) => <div key={item.number} className="relative grid grid-cols-[44px_1fr] gap-4 border-b border-border py-6 last:border-b-0 lg:block lg:border-b-0 lg:border-r lg:px-5 lg:py-0 lg:last:border-r-0"><span className="relative z-10 grid size-8 place-items-center rounded-full bg-accent text-[10px] font-bold text-accent-foreground">{item.number}</span><div className="lg:mt-7"><h3 className="display text-2xl">{item.title}</h3><p className="mt-3 whitespace-pre-line text-xs leading-5 text-muted-foreground">{item.details}</p></div></div>)}
          </div>
          <div className="mt-10"><ArrowLink>Explore our process</ArrowLink></div>
        </section>

        <section className="relative min-h-[680px] overflow-hidden border-y border-border">
          <img src={visualizerImage} alt="Landscape blueprint transitioning into a finished outdoor environment" className="absolute inset-0 h-full w-full object-cover" width={1600} height={912} loading="lazy" />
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

        <section id="dpg-university" className="section-shell">
          <SectionHeading eyebrow="DPG University" title={<>BETTER PROJECTS START<br /><span className="text-muted-foreground">WITH BETTER INFORMATION.</span></>} copy="Expert guidance for planning, designing and building an outdoor environment that lasts." />
          <div className="mt-12 grid gap-3 md:grid-cols-3">
            {articles.map((article, index) => <article key={article.title} className="group border border-border bg-card p-6 sm:p-8"><div className="flex items-center justify-between"><span className="eyebrow">{article.category}</span><span className="display text-4xl text-border">0{index + 1}</span></div><h3 className="display mt-16 text-3xl leading-none">{article.title}</h3><div className="mt-8 flex items-center justify-between border-t border-border pt-5"><span className="text-[10px] uppercase text-muted-foreground">{article.read}</span><ArrowRight className="size-5 text-accent transition-transform group-hover:translate-x-1" /></div></article>)}
          </div>
          <div className="mt-8"><ArrowLink>Explore DPG University</ArrowLink></div>
        </section>

        <section className="border-y border-border bg-secondary">
          <div className="mx-auto grid max-w-[1500px] lg:grid-cols-2">
            <div className="relative min-h-[520px] overflow-hidden"><img src={drivewayImage} alt="Established DPG craftsmanship at a finished Bay Area residence" className="absolute inset-0 h-full w-full object-cover grayscale-[30%]" width={1200} height={912} loading="lazy" /><div className="absolute inset-0 bg-[linear-gradient(0deg,var(--background)_0%,transparent_65%)]" /><div className="absolute bottom-8 left-6 border-l-2 border-accent pl-5"><p className="display text-3xl">THREE DECADES<br />OF BUILDING DIFFERENTLY.</p></div></div>
            <div className="flex flex-col justify-center p-7 sm:p-12 lg:p-16"><p className="eyebrow">Built on experience</p><h2 className="display mt-4 text-5xl leading-[.9] sm:text-7xl">ROOTED IN THE BAY AREA.<br /><span className="text-muted-foreground">BUILT FOR WHAT'S NEXT.</span></h2><p className="mt-7 max-w-xl text-sm leading-7 text-muted-foreground">DPG Outdoor Living brings design, planning and construction together under one roof. The result is a more thoughtful process and an outdoor environment built around how you want to live.</p><div className="mt-8"><ArrowLink>The DPG story</ArrowLink></div><p className="mt-8 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Presentation portrait to be replaced with approved founder photography.</p></div>
          </div>
        </section>

        <section className="relative min-h-[650px] overflow-hidden">
          <img src={blackhawkImage} alt="Completed Blackhawk outdoor living project" className="absolute inset-0 h-full w-full object-cover" width={1600} height={1008} loading="lazy" />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,var(--background)_0%,var(--hero-overlay)_55%,transparent_100%)]" />
          <div className="relative mx-auto flex min-h-[650px] max-w-[1500px] items-center px-5 sm:px-8 lg:px-10"><div className="max-w-2xl"><p className="eyebrow">Built for people. Remembered for the experience.</p><div className="mt-7 flex gap-1 text-accent">{[1,2,3,4,5].map((item) => <Star key={item} className="size-4 fill-current" />)}</div><blockquote className="display mt-7 text-4xl leading-[1.03] sm:text-6xl">“EXCEPTIONAL WORK, FROM THE FIRST CONVERSATION TO THE FINAL WALKTHROUGH.”</blockquote><p className="mt-8 text-xs uppercase text-muted-foreground">Homeowner · Danville, California · Complete Outdoor Living</p></div></div>
        </section>

        <section id="financing" className="border-y border-border bg-accent text-accent-foreground">
          <div className="mx-auto grid max-w-[1500px] gap-8 px-5 py-14 sm:px-8 lg:grid-cols-[1fr_auto] lg:items-center lg:px-10">
            <div><p className="text-[10px] font-bold uppercase tracking-[.18em]">Financing available</p><h2 className="display mt-3 text-5xl leading-none sm:text-7xl">BUILD NOW. ENJOY IT SOONER.</h2><p className="mt-4 max-w-2xl text-sm opacity-80">Flexible financing options can help bring the complete vision within reach.</p></div>
            <Button variant="outline" className="h-14 rounded-none border-accent-foreground bg-transparent px-7 text-xs uppercase text-accent-foreground hover:bg-accent-foreground hover:text-accent"><CircleDollarSign /> Explore financing</Button>
          </div>
        </section>

        <section id="start-project" className="section-shell">
          <div className="grid gap-12 lg:grid-cols-[.7fr_1.3fr] lg:gap-16">
            <div><p className="eyebrow">Start your project</p><h2 className="display mt-4 text-6xl leading-[.83] sm:text-8xl">LET'S BUILD<br />SOMETHING<br /><span className="text-accent">EXTRAORDINARY.</span></h2><p className="mt-7 max-w-md text-sm leading-7 text-muted-foreground">Tell us where you are and where you want to go. We'll bring the design, planning and craftsmanship together.</p><div className="mt-8 space-y-4 border-t border-border pt-6 text-xs uppercase"><p className="flex items-center gap-3"><Phone className="size-4 text-accent" />(925) 239-5645</p><p className="flex items-center gap-3"><DraftingCompass className="size-4 text-accent" />Bay Area, California</p></div></div>
            <ProjectForm />
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-secondary pb-10 pt-16">
        <div className="mx-auto max-w-[1500px] px-5 sm:px-8 lg:px-10">
          <div className="grid gap-12 border-b border-border pb-14 lg:grid-cols-[1.5fr_1fr_1fr]">
            <div><img src={logoAsset.url} alt="DPG Outdoor Living" className="h-auto w-72 max-w-full" /><p className="mt-6 max-w-sm text-sm leading-6 text-muted-foreground">Award-winning landscape design and construction for complete outdoor living.</p></div>
            <div><p className="eyebrow">Explore</p><div className="mt-5 grid grid-cols-2 gap-3 text-xs uppercase">{navItems.map((item) => <a key={item} href={`#${item.toLowerCase().replaceAll(" ", "-")}`} className="hover:text-accent">{item}</a>)}<a href="#start-project" className="hover:text-accent">Contact</a></div></div>
            <div><p className="eyebrow">Start a conversation</p><a href="tel:+19252395645" className="display mt-5 block text-3xl">(925) 239-5645</a><p className="mt-4 text-xs uppercase text-muted-foreground">Serving the San Francisco Bay Area</p></div>
          </div>
          <div className="grid gap-4 pt-6 text-[10px] uppercase tracking-[.12em] text-muted-foreground sm:grid-cols-[1fr_auto]"><p>© 2026 DPG Outdoor Living. Presentation concept.</p><p>Dream · Design · Build</p></div>
        </div>
      </footer>

      <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-50 grid h-16 grid-cols-5 border-t border-border bg-background/98 pb-[env(safe-area-inset-bottom)] lg:hidden">
        {[
          { label: "Home", icon: Home, href: "#home" },
          { label: "Services", icon: Hammer, href: "#services" },
          { label: "Projects", icon: HardHat, href: "#portfolio" },
          { label: "Call", icon: Phone, href: "tel:+19252395645" },
          { label: "Menu", icon: Menu, action: () => setMenuOpen(true) },
        ].map(({ label, icon: Icon, href, action }) => action ? (
          <Button key={label} variant="ghost" onClick={action} className="h-full flex-col gap-1 rounded-none px-1 text-[9px] uppercase"><Icon className="size-4" />{label}</Button>
        ) : (
          <a key={label} href={href} className={`flex flex-col items-center justify-center gap-1 text-[9px] uppercase ${label === "Call" ? "bg-accent text-accent-foreground" : "text-muted-foreground"}`}><Icon className="size-4" />{label}</a>
        ))}
      </nav>
    </div>
  );
}