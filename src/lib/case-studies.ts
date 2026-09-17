import blackhawkImage from "@/assets/project-blackhawk.jpg";
import lafayetteImage from "@/assets/project-lafayette.jpg";
import afterImage from "@/assets/transformation-after.jpg";
import beforeImage from "@/assets/transformation-before.jpg";
import blueprintImage from "@/assets/case-blueprint.jpg";
import renderingImage from "@/assets/case-rendering.jpg";
import constructionImage from "@/assets/case-construction.jpg";
import caseBeforeImage from "@/assets/case-before-blackhawk.jpg";
import poolImage from "@/assets/service-pool.jpg";
import kitchenImage from "@/assets/service-kitchen.jpg";
import landscapeImage from "@/assets/service-landscape.jpg";

export type CaseStudyStage = {
  label: string;
  caption: string;
  image: string;
};

export type CaseStudy = {
  slug: string;
  title: string;
  type: string;
  location: string;
  scope: string[];
  duration: string;
  summary: string;
  heroImage: string;
  heroAlt: string;
  challenge: string[];
  design: string[];
  build: string[];
  result: string[];
  highlights: { value: string; label: string }[];
  stages: CaseStudyStage[];
  gallery: { image: string; alt: string }[];
  testimonial: { quote: string; name: string; detail: string };
};

export const caseStudies: CaseStudy[] = [
  {
    slug: "blackhawk-residence",
    title: "Blackhawk Residence",
    type: "Pools",
    location: "Blackhawk, California",
    scope: ["Custom pool & spa", "Paver terracing", "Outdoor kitchen", "Landscape lighting"],
    duration: "Design 8 weeks · Build 16 weeks",
    summary:
      "A steeply sloped estate yard rebuilt into three usable terraces around a custom pool, stone paver decking and a full outdoor kitchen.",
    heroImage: blackhawkImage,
    heroAlt: "Completed Blackhawk residence pool and terrace at dusk",
    challenge: [
      "The rear yard dropped nearly twelve feet from the house to the property line, leaving a narrow strip of usable ground and an aging retaining wall showing movement.",
      "Drainage from the hillside crossed the entire property, and the family wanted a pool, dining and lounging without the yard feeling like a series of disconnected steps.",
    ],
    design: [
      "We set the pool on the middle terrace so it reads at eye level from the main living rooms, then used broad stone stairs and a seat wall to make the grade change feel intentional.",
      "Material selections were narrowed to a single stone family so the walls, decking and kitchen surround belong to one composition rather than competing finishes.",
    ],
    build: [
      "Engineered retaining walls and subsurface drainage were installed first, followed by the pool shell, plumbing and electrical rough-in.",
      "Our own crews set every paver and stone cap, with the outdoor kitchen, fire feature and low-voltage lighting integrated before final planting.",
    ],
    result: [
      "The property gained three connected outdoor rooms — swim, dine and lounge — usable from spring through late fall.",
      "Hillside water is now captured and routed away from the structure, and the terraces read as an extension of the architecture instead of a retrofit.",
    ],
    highlights: [
      { value: "12 FT", label: "Grade change resolved" },
      { value: "3", label: "Connected terraces" },
      { value: "24 WKS", label: "Design through delivery" },
    ],
    stages: [
      { label: "Before", caption: "Sloped yard with failing retaining wall and no usable flat ground.", image: caseBeforeImage },
      { label: "Blueprint", caption: "Site plan locating pool, terraces, kitchen and planting zones.", image: blueprintImage },
      { label: "Concept rendering", caption: "Evening rendering used to confirm materials and lighting.", image: renderingImage },
      { label: "Construction", caption: "Pool shell, drainage and base preparation underway.", image: constructionImage },
      { label: "After", caption: "Finished terraces, pool and outdoor kitchen in use.", image: blackhawkImage },
    ],
    gallery: [
      { image: poolImage, alt: "Custom pool with stone coping" },
      { image: kitchenImage, alt: "Outdoor kitchen and dining terrace" },
      { image: landscapeImage, alt: "Planting and lighting along the upper terrace" },
    ],
    testimonial: {
      quote:
        "They took the part of our property we never used and turned it into the part we never leave.",
      name: "Presentation testimonial — pending client verification",
      detail: "Blackhawk · Pool, terraces & outdoor kitchen",
    },
  },
  {
    slug: "danville-transformation",
    title: "Danville Transformation",
    type: "Landscapes",
    location: "Danville, California",
    scope: ["Complete outdoor living", "Pool & spa", "Patio", "Outdoor kitchen", "Landscape design"],
    duration: "Design 6 weeks · Build 14 weeks",
    summary:
      "A tired suburban backyard rebuilt end to end into a destination for swimming, cooking and evening entertaining.",
    heroImage: afterImage,
    heroAlt: "Completed Danville backyard transformation at dusk",
    challenge: [
      "The yard was a flat rectangle of patchy lawn and cracked concrete with no shade, no evening lighting and no reason to spend time outside.",
      "The family entertains often and needed the space to work for a dinner for six and a party of forty without feeling rearranged.",
    ],
    design: [
      "We zoned the yard into swim, cook and gather areas connected by a single paving language, keeping the sightline from the kitchen door to the pool completely open.",
      "Lighting was designed at the same time as the hardscape so the yard has a second personality after sunset rather than an afterthought of fixtures.",
    ],
    build: [
      "Demolition and full regrading came first, followed by pool excavation, utilities and the base for every paved surface.",
      "The kitchen, fire feature, planting and lighting were installed as one coordinated sequence by our crews and project manager.",
    ],
    result: [
      "The property went from unused to the primary living space of the home for most of the year.",
      "Every zone is reachable without crossing another, which is what lets the same yard host a quiet dinner or a large gathering.",
    ],
    highlights: [
      { value: "100%", label: "Property rebuilt" },
      { value: "3", label: "Entertaining zones" },
      { value: "20 WKS", label: "Design through delivery" },
    ],
    stages: [
      { label: "Before", caption: "Patchy lawn, cracked concrete and no evening use.", image: beforeImage },
      { label: "Blueprint", caption: "Master plan setting zones, circulation and planting.", image: blueprintImage },
      { label: "Concept rendering", caption: "Rendering used to approve materials and lighting levels.", image: renderingImage },
      { label: "Construction", caption: "Regrading, pool excavation and base work in progress.", image: constructionImage },
      { label: "After", caption: "Completed outdoor living environment.", image: afterImage },
    ],
    gallery: [
      { image: afterImage, alt: "Pool and patio at dusk" },
      { image: kitchenImage, alt: "Outdoor kitchen and bar seating" },
      { image: landscapeImage, alt: "Planting and pathway lighting" },
    ],
    testimonial: {
      quote:
        "We stopped talking about remodeling the inside of the house. The best room we have is outside now.",
      name: "Presentation testimonial — pending client verification",
      detail: "Danville · Complete outdoor living",
    },
  },
  {
    slug: "lafayette-retreat",
    title: "Lafayette Retreat",
    type: "Patios",
    location: "Lafayette, California",
    scope: ["Entertaining patio", "Custom pergola", "Landscape", "Lighting"],
    duration: "Design 5 weeks · Build 9 weeks",
    summary:
      "A shaded entertaining terrace with a custom pergola, layered planting and evening lighting for a wooded hillside lot.",
    heroImage: lafayetteImage,
    heroAlt: "Completed Lafayette patio and pergola in evening light",
    challenge: [
      "Afternoon sun made the existing patio unusable for most of the summer, and the surface was too small for the family's table.",
      "Mature oaks limited where footings could be placed, so the structure had to be designed around the existing root zones.",
    ],
    design: [
      "The pergola was sized and positioned to shade the dining area at the hours the family actually uses it, with beam spacing tuned for filtered light.",
      "The patio footprint was extended in the one direction that avoided the protected root zones, keeping the trees as the backdrop of the space.",
    ],
    build: [
      "Footings were hand-dug where required, and the structure was fabricated to withstand hillside wind loading.",
      "Paving, planting and low-voltage lighting followed, with the entire terrace finished in a single continuous material.",
    ],
    result: [
      "The terrace is comfortable through summer afternoons and becomes the family's dining room most evenings.",
      "The mature trees were preserved, and the structure reads as part of the original architecture.",
    ],
    highlights: [
      { value: "2X", label: "Usable terrace area" },
      { value: "0", label: "Mature trees removed" },
      { value: "14 WKS", label: "Design through delivery" },
    ],
    stages: [
      { label: "Before", caption: "Undersized, fully exposed patio.", image: caseBeforeImage },
      { label: "Blueprint", caption: "Layout locating the pergola clear of protected root zones.", image: blueprintImage },
      { label: "Concept rendering", caption: "Rendering confirming shade coverage and finishes.", image: renderingImage },
      { label: "Construction", caption: "Base preparation and structural framing.", image: constructionImage },
      { label: "After", caption: "Finished terrace and pergola.", image: lafayetteImage },
    ],
    gallery: [
      { image: lafayetteImage, alt: "Pergola over the dining terrace" },
      { image: landscapeImage, alt: "Layered planting around the patio" },
      { image: kitchenImage, alt: "Evening entertaining setting" },
    ],
    testimonial: {
      quote: "We eat outside now from April to October. That was the whole point, and they hit it exactly.",
      name: "Presentation testimonial — pending client verification",
      detail: "Lafayette · Patio & pergola",
    },
  },
];

export const caseStudyBySlug = Object.fromEntries(
  caseStudies.map((study) => [study.slug, study]),
) as Record<string, CaseStudy>;
