import { createFileRoute } from "@tanstack/react-router";
import { Clock, DraftingCompass, Mail, Phone } from "lucide-react";

import { ProjectForm } from "@/components/project-form";
import { SiteShell } from "@/components/site-shell";
import { PHONE_DISPLAY, PHONE_HREF } from "@/lib/site-content";

export const Route = createFileRoute("/contact")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Start Your Project | Contact DPG Outdoor Living" },
      {
        name: "description",
        content:
          "Tell DPG Outdoor Living about your Bay Area pool, driveway, landscape, patio or outdoor kitchen project and start the design-build conversation.",
      },
      { property: "og:title", content: "Let's Build Something Extraordinary | DPG Outdoor Living" },
      { property: "og:description", content: "Start your Bay Area outdoor living project with DPG." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ContactPage,
});

function ContactPage() {
  return (
    <SiteShell>
      <section className="section-shell pt-32 lg:pt-40">
        <div className="grid gap-12 lg:grid-cols-[.7fr_1.3fr] lg:gap-16">
          <div data-motion>
            <p className="eyebrow kinetic-eyebrow">Start your project</p>
            <div className="kinetic-title-mask"><h1 className="display mt-4 text-6xl leading-[.83] sm:text-7xl">
              LET'S BUILD
              <br />
              SOMETHING
              <br />
              <span className="text-accent">EXTRAORDINARY.</span>
            </h1></div>
            <p className="mt-7 max-w-md text-sm leading-7 text-muted-foreground">
              Tell us where you are and where you want to go. We'll bring the design, planning and craftsmanship together.
            </p>
            <div className="mt-8 space-y-4 border-t border-border pt-6 text-xs uppercase">
              <a href={PHONE_HREF} className="flex items-center gap-3">
                <Phone className="size-4 text-accent" />
                {PHONE_DISPLAY}
              </a>
              <p className="flex items-center gap-3">
                <Mail className="size-4 text-accent" />
                Email address to be confirmed
              </p>
              <p className="flex items-center gap-3">
                <DraftingCompass className="size-4 text-accent" />
                Bay Area, California
              </p>
              <p className="flex items-center gap-3">
                <Clock className="size-4 text-accent" />
                Mon–Fri · Business hours to be confirmed
              </p>
            </div>
          </div>
          <ProjectForm />
        </div>
      </section>
    </SiteShell>
  );
}
