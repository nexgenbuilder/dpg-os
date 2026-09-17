import drivewayHero from "@/assets/hero-driveways.jpg";
import landscapeHero from "@/assets/hero-landscape-design.jpg";
import poolsHero from "@/assets/hero-pools.jpg";
import patiosHero from "@/assets/hero-patios.jpg";
import kitchensHero from "@/assets/hero-outdoor-kitchens.jpg";
import pergolasHero from "@/assets/hero-pergolas.jpg";

import drivewayImage from "@/assets/service-driveway.jpg";
import landscapeImage from "@/assets/service-landscape.jpg";
import kitchenImage from "@/assets/service-kitchen.jpg";
import poolImage from "@/assets/service-pool.jpg";
import afterImage from "@/assets/transformation-after.jpg";
import blackhawkImage from "@/assets/project-blackhawk.jpg";
import lafayetteImage from "@/assets/project-lafayette.jpg";

export type ServiceSlug =
  | "/driveways"
  | "/landscape-design"
  | "/pools"
  | "/patios-pool-decks"
  | "/outdoor-kitchens"
  | "/pergolas";

export type ServicePage = {
  slug: ServiceSlug;
  name: string;
  eyebrow: string;
  titleLines: [string, string, string];
  heroCopy: string;
  heroImage: string;
  heroAlt: string;
  overviewTitle: string;
  overview: string[];
  benefits: { title: string; body: string }[];
  gallery: { image: string; alt: string }[];
  materialsTitle: string;
  materials: { name: string; body: string }[];
  faqs: { question: string; answer: string }[];
  testimonial: { quote: string; name: string; city: string; type: string };
};

export const servicePages: ServicePage[] = [
  {
    slug: "/driveways",
    name: "Driveways",
    eyebrow: "Driveways",
    titleLines: ["DURABLE.", "BEAUTIFUL.", "BUILT TO LAST."],
    heroCopy:
      "Paver and concrete driveways engineered for Bay Area soil, drainage and daily use—finished with edges and detailing that lift the entire property.",
    heroImage: drivewayHero,
    heroAlt: "Luxury paver driveway lit at dusk in front of a modern Bay Area home",
    overviewTitle: "THE FIRST THING ANYONE SEES.",
    overview: [
      "A driveway carries more weight than any other surface on the property—literally and visually. We design it as architecture, not paving: proportion, banding, borders and transitions that tie the entry to the house.",
      "Every installation starts underground. Proper excavation, compacted base depth, drainage and edge restraint are what keep a driveway flat, tight and true through decades of Bay Area seasons.",
    ],
    benefits: [
      { title: "Engineered base", body: "Excavation and compaction specified for your soil conditions, not a one-size template." },
      { title: "Drainage first", body: "Grading, channel drains and permeable options that move water away from the house." },
      { title: "Design detailing", body: "Borders, banding and pattern transitions that read as intentional architecture." },
      { title: "Long-term stability", body: "Edge restraint and polymeric jointing to resist shifting, weeds and settling." },
    ],
    gallery: [
      { image: drivewayImage, alt: "Herringbone paver driveway with stone border" },
      { image: blackhawkImage, alt: "Estate driveway and motor court" },
      { image: landscapeImage, alt: "Driveway edge planting and landscape lighting" },
    ],
    materialsTitle: "MATERIALS & OPTIONS",
    materials: [
      { name: "Interlocking pavers", body: "Herringbone, running bond and ashlar patterns in a wide range of stone tones." },
      { name: "Permeable pavers", body: "Infiltration systems that manage stormwater and can help with site requirements." },
      { name: "Poured concrete", body: "Broom, sandblast and exposed aggregate finishes with control-joint layout by design." },
      { name: "Entry features", body: "Motor courts, inlaid medallions, lighting, pillars and address detailing." },
    ],
    faqs: [
      { question: "How long does a driveway project take?", answer: "Most residential driveways run one to three weeks on site once permits and materials are in place. Your timeline is confirmed during planning." },
      { question: "Can you work around daily vehicle access?", answer: "Yes. We stage the work and coordinate access so the property stays usable wherever site conditions allow." },
      { question: "Pavers or concrete?", answer: "Pavers offer repairability and design range; concrete offers a monolithic look at a different price point. We walk you through both against your goals." },
    ],
    testimonial: {
      quote: "The driveway completely changed how the house presents itself from the street. The detailing is what sold us.",
      name: "Presentation testimonial — pending client verification",
      city: "Danville, California",
      type: "Paver driveway",
    },
  },
  {
    slug: "/landscape-design",
    name: "Landscape Design",
    eyebrow: "Landscape design",
    titleLines: ["INSPIRED SPACES", "FOR EVERY", "PROPERTY."],
    heroCopy:
      "Planting, grading, lighting and hardscape composed as one design so the property reads as a single, intentional environment.",
    heroImage: landscapeHero,
    heroAlt: "Designed residential landscape with uplit olive trees and stone path",
    overviewTitle: "DESIGN THAT HOLDS THE WHOLE PROPERTY TOGETHER.",
    overview: [
      "Great landscapes are not a collection of features. They are one composition—circulation, elevation, planting, light and material working together from the front entry to the back fence.",
      "Because we design and build, the plan you approve is the plan our crews execute. No translation loss between a designer's rendering and what actually gets installed.",
    ],
    benefits: [
      { title: "One composition", body: "Hardscape, planting and lighting designed together instead of phased in isolation." },
      { title: "Climate-appropriate planting", body: "Palettes selected for Bay Area water, sun and soil realities." },
      { title: "Grading and drainage", body: "Elevation and water handling resolved before anything decorative is placed." },
      { title: "Evening presence", body: "Layered low-voltage lighting so the property performs after dark." },
    ],
    gallery: [
      { image: landscapeImage, alt: "Layered planting and stone walkway" },
      { image: afterImage, alt: "Completed landscape transformation with pool" },
      { image: lafayetteImage, alt: "Shaded terrace within a designed landscape" },
    ],
    materialsTitle: "DESIGN ELEMENTS",
    materials: [
      { name: "Planting design", body: "Structure, seasonal interest and low-maintenance massing tuned to your tolerance for upkeep." },
      { name: "Irrigation", body: "Zoned drip and smart controllers that match water to plant type." },
      { name: "Lighting", body: "Path, uplight, wash and step lighting integrated into the plan from the start." },
      { name: "Walls & grading", body: "Retaining walls, terracing and steps that make sloped lots usable." },
    ],
    faqs: [
      { question: "Do you provide drawings before construction?", answer: "Yes. Concept plans, material selections and visualizations are produced during the design stage so you see the result before we build." },
      { question: "Can you phase a large property?", answer: "Absolutely. We design the full property, then build in stages that fit your timeline and budget." },
      { question: "Do you handle permits?", answer: "Permitting, engineering and inspections are coordinated by our team during the planning stage." },
    ],
    testimonial: {
      quote: "They designed the entire property as one idea. Every part of the yard finally connects.",
      name: "Presentation testimonial — pending client verification",
      city: "Lafayette, California",
      type: "Full landscape design",
    },
  },
  {
    slug: "/pools",
    name: "Pools",
    eyebrow: "Pools & spas",
    titleLines: ["CUSTOM POOLS", "BUILT FOR", "YOUR LIFESTYLE."],
    heroCopy:
      "Custom pools, spas and water features designed alongside the surrounding deck, landscape and lighting rather than added afterward.",
    heroImage: poolsHero,
    heroAlt: "Custom modern pool with spa and water features glowing at night",
    overviewTitle: "A POOL IS A STRUCTURE, NOT AN ACCESSORY.",
    overview: [
      "We design the pool and everything around it at the same time: deck elevations, coping, shade, kitchen, planting and lighting. That is why a DPG pool never looks dropped into a yard.",
      "Structural engineering, hydraulics and equipment selection are handled with the same seriousness as the finishes—because that is what determines how the pool runs for the next twenty years.",
    ],
    benefits: [
      { title: "Integrated design", body: "Pool, deck, structures and landscape drawn as one environment." },
      { title: "Engineered structure", body: "Steel, gunite and hydraulics specified for your site and soil." },
      { title: "Efficient equipment", body: "Variable-speed pumps, sanitization and automation selected for running cost." },
      { title: "Night performance", body: "Water, deck and landscape lighting designed as a single scene." },
    ],
    gallery: [
      { image: poolImage, alt: "Custom pool with stone deck" },
      { image: blackhawkImage, alt: "Estate pool with terraced pavers" },
      { image: afterImage, alt: "Backyard pool and outdoor kitchen at dusk" },
    ],
    materialsTitle: "OPTIONS & FEATURES",
    materials: [
      { name: "Finishes", body: "Pebble, quartz and glass-tile interiors with coping and waterline detailing to match." },
      { name: "Spas & water features", body: "Raised spas, spillways, sheer descents and fire-and-water combinations." },
      { name: "Automation", body: "App control for heat, lights, features and cleaning schedules." },
      { name: "Safety", body: "Fencing, covers and alarms planned into the design rather than added later." },
    ],
    faqs: [
      { question: "How long does a custom pool take?", answer: "Design and permitting typically precede a multi-month build. Your schedule is confirmed before construction begins." },
      { question: "Can you build on a slope?", answer: "Yes. Sloped and hillside lots are common in our work and are handled with engineered walls and terracing." },
      { question: "Can the pool come later?", answer: "We can design the full environment now and build the pool in a later phase without redoing work." },
    ],
    testimonial: {
      quote: "The pool, the deck and the kitchen all feel like one project because they were designed as one project.",
      name: "Presentation testimonial — pending client verification",
      city: "Blackhawk, California",
      type: "Custom pool and spa",
    },
  },
  {
    slug: "/patios-pool-decks",
    name: "Patios & Pool Decks",
    eyebrow: "Patios & pool decks",
    titleLines: ["EXPAND YOUR", "LIVING SPACE", "OUTDOORS."],
    heroCopy:
      "Entertaining surfaces built for comfort underfoot and long-term stability, with materials selected for texture, heat and character.",
    heroImage: patiosHero,
    heroAlt: "Large paver patio and pool deck with fire feature at dusk",
    overviewTitle: "THE ROOM YOU ACTUALLY LIVE IN.",
    overview: [
      "A patio is where the outdoor project becomes usable. We size it around real furniture, real circulation and the way you actually host—not around whatever space was left over.",
      "Material choice matters underfoot. We select surfaces for heat, slip resistance and texture, then detail the edges, steps and transitions so the whole deck reads as one plane.",
    ],
    benefits: [
      { title: "Planned for furniture", body: "Zones dimensioned around dining, lounging and circulation before a paver is cut." },
      { title: "Cool underfoot", body: "Surfaces chosen for heat and slip performance around water." },
      { title: "Stable over time", body: "Compacted base, drainage and edge detailing that prevent settling and lippage." },
      { title: "Seamless transitions", body: "Steps, coping and thresholds that connect house, deck and landscape." },
    ],
    gallery: [
      { image: kitchenImage, alt: "Paver patio with outdoor seating" },
      { image: lafayetteImage, alt: "Shaded terrace with pergola" },
      { image: afterImage, alt: "Pool deck and entertaining patio" },
    ],
    materialsTitle: "SURFACES & DETAILS",
    materials: [
      { name: "Porcelain pavers", body: "Large-format, low-maintenance surfaces with excellent heat performance." },
      { name: "Natural stone", body: "Travertine, bluestone and flagstone for depth and character." },
      { name: "Concrete pavers", body: "Broad color and format range with repairable modular construction." },
      { name: "Built-in features", body: "Fire pits, seat walls, planters and integrated lighting." },
    ],
    faqs: [
      { question: "How big should a patio be?", answer: "We start from how you entertain and lay out actual furniture footprints, then size the space around them." },
      { question: "Can you match an existing pool deck?", answer: "Often yes. We assess the existing material and detail the transition so additions do not look patched on." },
      { question: "What maintenance is required?", answer: "Most surfaces need periodic cleaning and joint attention. We provide care guidance at the final walkthrough." },
    ],
    testimonial: {
      quote: "We spend every evening out there now. The space was designed around how we actually use it.",
      name: "Presentation testimonial — pending client verification",
      city: "Walnut Creek, California",
      type: "Patio and pool deck",
    },
  },
  {
    slug: "/outdoor-kitchens",
    name: "Outdoor Kitchens",
    eyebrow: "Outdoor kitchens",
    titleLines: ["COOK.", "ENTERTAIN.", "CREATE MEMORIES."],
    heroCopy:
      "Full outdoor kitchens with weather-rated cabinetry, stone surfaces and layouts planned around how you actually host.",
    heroImage: kitchensHero,
    heroAlt: "Luxury outdoor kitchen with stone island and bar seating at night",
    overviewTitle: "BUILT FOR THE WAY YOU HOST.",
    overview: [
      "The best outdoor kitchens are planned like indoor ones: work triangle, prep space, landing zones and seating that keeps guests close to the cook without crowding the grill.",
      "Every component is specified for the outdoors—weather-rated cabinetry, sealed stone, protected utilities and ventilation handled correctly under any structure.",
    ],
    benefits: [
      { title: "Real working layout", body: "Prep, cook, serve and seating zones planned before cabinetry is ordered." },
      { title: "Weather-rated build", body: "Materials and hardware selected to survive sun, rain and salt air." },
      { title: "Utilities done right", body: "Gas, electrical, water and drainage coordinated and permitted." },
      { title: "Hosting comfort", body: "Bar seating, lighting and shade so the kitchen is used year-round." },
    ],
    gallery: [
      { image: kitchenImage, alt: "Outdoor kitchen island with grill" },
      { image: afterImage, alt: "Outdoor kitchen within a full backyard build" },
      { image: lafayetteImage, alt: "Covered outdoor dining area" },
    ],
    materialsTitle: "COMPONENTS & FINISHES",
    materials: [
      { name: "Cabinetry", body: "Marine-grade polymer, stainless and masonry bases built for exterior exposure." },
      { name: "Countertops", body: "Granite, porcelain and sealed concrete with overhangs sized for seating." },
      { name: "Appliances", body: "Grills, side burners, pizza ovens, refrigeration, ice and ventilation." },
      { name: "Bar & seating", body: "Raised bars, integrated stools, task lighting and heaters." },
    ],
    faqs: [
      { question: "Do I need a permit?", answer: "Gas, electrical and plumbing work typically require permits. We handle that coordination during planning." },
      { question: "Can you match my indoor kitchen?", answer: "We can carry finishes and detailing outside while substituting exterior-rated materials." },
      { question: "Can it be covered?", answer: "Yes—pergolas, cabanas and roofed structures are designed alongside the kitchen with correct ventilation." },
    ],
    testimonial: {
      quote: "It is a real kitchen, not a grill in a wall. We cook out there more than we do inside now.",
      name: "Presentation testimonial — pending client verification",
      city: "Danville, California",
      type: "Outdoor kitchen",
    },
  },
  {
    slug: "/pergolas",
    name: "Pergolas & Structures",
    eyebrow: "Pergolas & structures",
    titleLines: ["SHADE.", "STYLE.", "FUNCTION."],
    heroCopy:
      "Pergolas, cabanas and shade structures that anchor the yard architecturally and make the space usable across more of the year.",
    heroImage: pergolasHero,
    heroAlt: "Modern pergola with louvered roof over an outdoor lounge at dusk",
    overviewTitle: "STRUCTURE GIVES THE YARD ITS ARCHITECTURE.",
    overview: [
      "A well-placed structure does more than provide shade. It defines rooms, frames views and gives the yard the same sense of architecture as the house.",
      "We engineer footings, spans and attachments properly, then detail the structure so its proportions and materials belong to the property rather than sitting on top of it.",
    ],
    benefits: [
      { title: "Architectural proportion", body: "Spans, posts and beam depth scaled to the house, not to a catalog kit." },
      { title: "Engineered and permitted", body: "Footings, connections and load paths designed and inspected." },
      { title: "Year-round use", body: "Shade, heat, lighting and screening that extend the season." },
      { title: "Integrated systems", body: "Fans, speakers, heaters and lighting built in rather than added later." },
    ],
    gallery: [
      { image: lafayetteImage, alt: "Custom pergola over an entertaining terrace" },
      { image: kitchenImage, alt: "Covered outdoor kitchen structure" },
      { image: afterImage, alt: "Shade structure within a completed backyard" },
    ],
    materialsTitle: "STRUCTURE TYPES",
    materials: [
      { name: "Timber pergolas", body: "Cedar and douglas fir with stained or painted finishes and custom rafter detailing." },
      { name: "Louvered systems", body: "Adjustable and motorized roofs for sun, shade and rain control." },
      { name: "Cabanas & pavilions", body: "Fully roofed structures for kitchens, lounges and poolside retreats." },
      { name: "Screening & privacy", body: "Slat walls, shades and planting-integrated screens." },
    ],
    faqs: [
      { question: "Attached or freestanding?", answer: "Both work. Attachment depends on your roof structure and the room you are extending; we assess it on site." },
      { question: "Will it survive wind and sun?", answer: "Structures are engineered for local loads and finished with exterior-rated coatings and hardware." },
      { question: "Can lighting and heat be included?", answer: "Yes—fans, heaters, speakers and lighting are wired during construction, not retrofitted." },
    ],
    testimonial: {
      quote: "The pergola made the backyard feel like a room. We use it in every season now.",
      name: "Presentation testimonial — pending client verification",
      city: "Alamo, California",
      type: "Custom pergola",
    },
  },
];

export const servicePageBySlug = Object.fromEntries(servicePages.map((page) => [page.slug, page]));
