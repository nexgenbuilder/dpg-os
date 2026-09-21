import { Award, BadgeCheck, Quote, Star } from "lucide-react";

import daveAwardsAsset from "@/assets/dave-garcia-awards.png.asset.json";
import { ManagedImage } from "@/components/managed-image";
import { AnimatedMetric } from "@/components/site-motion";
import { metrics } from "@/lib/site-content";

const awards = [
  { year: "2014", items: ["NARI — Residential Exterior Project · $150,000–$250,000"] },
  { year: "2016", items: ["NARI — Bay Area Remodeling Awards"] },
  { year: "2017", items: ["Best of Houzz · Service"] },
  { year: "2018", items: ["Best of Houzz · Service"] },
  { year: "2019", items: ["NARI — Bay Area Remodeling Awards · Residential", "Best of Houzz · Service"] },
  { year: "2020", items: ["NARI Regional CotY Winner · Landscape Design / Outdoor Living · Over $250,000"] },
  { year: "2021", items: ["NARI — Residential Hardscape · $250,000–$1,000,000"] },
  { year: "2022", items: ["NARI — Bay Area Remodeling Awards Winner"] },
  { year: "2024", items: ["Best of Houzz · Design", "Best of Houzz · Service"] },
] as const;

const credentials = [
  ["CMHA", "Certified Concrete Paver Installer"],
  ["HomeAdvisor", "Elite Service"],
  ["HomeAdvisor", "Top Rated"],
] as const;

const reviews = [
  { name: "Roberta S.", location: "Lafayette, California", quote: "I just finished a total design and build landscape project with DPG. The whole team was easy to work with, reliable and delivered excellent quality. Highly recommended!" },
  { name: "Bella R.", location: "Brentwood, California", quote: "Our HOA needed a new swimming pool deck for the area around the pool. We saw DPG had won a bunch of awards and also a lot of great reviews so we asked them to bid. They were easily the most professional and the price was great. The finished paver deck is really beautiful." },
  { name: "Nancy G.", location: "Alamo, California", quote: "We had been dreaming of a new paver driveway for years, so we finally pulled the trigger and hired Dave at DPG. His crew did a fabulous job. They made the entire process easy." },
  { name: "Cathryn D.", location: "Orinda, California", quote: "So impressed with the work done by DPG on our side yard and patio pavers. The design phase went so smoothly, and installation by their team was so fast. Really happy with the transformation!" },
  { name: "Patty P.", location: "Walnut Creek, California", quote: "Good communication, great service, gorgeous pavers. Love this company!" },
  { name: "Vince", location: "East Bay, California", quote: "DPG exceeded all my expectations. Their team was professional, detail-oriented, and passionate about their work. They transformed my outdoor space into something beautiful and functional, with expert craftsmanship and high-quality materials. DPG is the best choice." },
] as const;

export function HomeProof() {
  return (
    <>
      <section className="overflow-hidden border-y border-border bg-secondary" aria-labelledby="recognition-title">
        <div className="mx-auto grid max-w-[1500px] lg:grid-cols-[.78fr_1.22fr]">
          <div className="recognition-portrait relative min-h-[520px] overflow-hidden border-b border-border bg-card lg:min-h-[720px] lg:border-b-0 lg:border-r">
            <div className="absolute inset-0 blueprint-grid opacity-20" />
            <ManagedImage
              placementKey="home.recognition-portrait"
              fallback={daveAwardsAsset.url}
              fallbackAlt="DPG founder Dave Garcia holding four NARI remodeling awards"
              className="absolute inset-x-0 bottom-0 mx-auto h-[95%] w-full object-contain object-bottom"
              width={759}
              height={1158}
              loading="eager"
            />
            <div className="absolute inset-x-0 bottom-0 h-40 bg-[linear-gradient(0deg,var(--secondary)_0%,transparent_100%)]" />
            <div className="absolute bottom-7 left-5 border-l-2 border-accent pl-4 sm:left-8">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">Founder · Designer · Builder</p>
              <p className="display mt-1 text-3xl">Dave Garcia</p>
            </div>
          </div>

          <div className="flex flex-col justify-center px-5 py-16 sm:px-8 lg:px-12 lg:py-20 xl:px-16">
            <p className="eyebrow kinetic-eyebrow" data-motion>Built on experience</p>
            <div className="kinetic-title-mask mt-4" data-motion>
              <h2 id="recognition-title" className="display text-5xl leading-[.84] sm:text-7xl xl:text-8xl">
                AWARD-WINNING<br /><span className="text-accent">CRAFTSMANSHIP.</span>
              </h2>
            </div>
            <p className="mt-7 max-w-2xl text-base leading-7 text-muted-foreground" data-motion>
              Recognized across more than a decade of outdoor living excellence—and backed by over 30 years of designing and building spaces throughout the Bay Area.
            </p>
            <div className="mt-10 grid grid-cols-2 border-l border-t border-border xl:grid-cols-5" data-motion>
              {metrics.map(({ value, label, icon: Icon }) => (
                <div key={label} className="min-h-32 border-b border-r border-border p-4">
                  <Icon className="size-5 text-accent" strokeWidth={1.5} />
                  <p className="display mt-5 text-2xl leading-none"><AnimatedMetric value={value} /></p>
                  <p className="mt-2 text-[9px] uppercase leading-4 text-muted-foreground">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="border-t border-border px-5 py-16 sm:px-8 lg:px-10 lg:py-24">
          <div className="mx-auto max-w-[1500px]">
            <div className="grid gap-6 lg:grid-cols-[.6fr_1.4fr] lg:items-end">
              <div data-motion>
                <p className="eyebrow kinetic-eyebrow">Awards & recognition</p>
                <h3 className="display mt-4 text-5xl leading-[.88] sm:text-6xl">A DECADE OF<br />EXCELLENCE.</h3>
              </div>
              <p className="max-w-2xl text-sm leading-7 text-muted-foreground lg:justify-self-end" data-motion>
                Separate project awards preserved by year and category—from NARI and regional CotY recognition to Best of Houzz honors.
              </p>
            </div>

            <div className="award-timeline mt-12 grid gap-px bg-border md:grid-cols-3 xl:grid-cols-9" data-motion>
              {awards.map((award, index) => (
                <article key={award.year} data-motion-item className="group relative min-h-48 bg-background p-4">
                  <span className="display text-4xl text-accent">{award.year}</span>
                  <span className="absolute left-0 top-[4.6rem] h-px w-full bg-border" />
                  <span className="absolute left-4 top-[4.45rem] size-1.5 bg-accent" aria-hidden="true" />
                  <div className="mt-8 space-y-4">
                    {award.items.map((item) => <p key={item} className="text-[10px] font-semibold uppercase leading-4 text-muted-foreground">{item}</p>)}
                  </div>
                </article>
              ))}
            </div>

            <div className="mt-10 grid gap-px bg-border md:grid-cols-3" data-motion>
              {credentials.map(([organization, credential]) => (
                <div key={credential} data-motion-item className="flex items-center gap-4 bg-card p-5">
                  <BadgeCheck className="size-7 shrink-0 text-accent" strokeWidth={1.5} />
                  <div><p className="text-[10px] font-bold uppercase text-accent">{organization}</p><p className="mt-1 text-sm font-semibold uppercase">{credential}</p></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section-shell" aria-labelledby="reviews-title">
        <div className="grid gap-7 lg:grid-cols-[1fr_.55fr] lg:items-end">
          <div data-motion>
            <p className="eyebrow kinetic-eyebrow">What our clients say</p>
            <h2 id="reviews-title" className="display mt-4 text-5xl leading-[.88] sm:text-7xl">TRUST BUILT<br /><span className="text-muted-foreground">PROJECT BY PROJECT.</span></h2>
          </div>
          <div className="flex items-center gap-2 lg:justify-self-end" aria-label="All reviews are five stars">
            {[1, 2, 3, 4, 5].map((star) => <Star key={star} className="size-5 fill-current text-accent" />)}
            <span className="ml-2 text-xs font-bold uppercase">Six client stories</span>
          </div>
        </div>
        <div className="mt-12 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          {reviews.map((review) => (
            <article key={review.name} data-motion data-motion-item className="kinetic-card flex min-h-72 flex-col border border-border bg-card p-6 sm:p-7">
              <Quote className="size-8 text-accent" strokeWidth={1.4} aria-hidden="true" />
              <blockquote className="mt-6 flex-1 text-sm leading-7 text-foreground/90">“{review.quote}”</blockquote>
              <div className="mt-7 border-t border-border pt-5">
                <p className="text-xs font-bold uppercase">{review.name}</p>
                <p className="mt-1 text-[10px] uppercase text-muted-foreground">{review.location}</p>
                <div className="mt-3 flex gap-1 text-accent" aria-label="Five stars">{[1, 2, 3, 4, 5].map((star) => <Star key={star} className="size-3 fill-current" />)}</div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}