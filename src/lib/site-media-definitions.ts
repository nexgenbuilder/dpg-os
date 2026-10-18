import hero from "@/assets/dpg-hero.jpg";
import visualizer from "@/assets/dpg-visualizer.jpg";
import driveway from "@/assets/service-driveway.jpg";
import landscape from "@/assets/service-landscape.jpg";
import pool from "@/assets/service-pool.jpg";
import kitchen from "@/assets/service-kitchen.jpg";
import blackhawk from "@/assets/project-blackhawk.jpg";
import lafayette from "@/assets/project-lafayette.jpg";
import before from "@/assets/transformation-before.jpg";
import after from "@/assets/transformation-after.jpg";
import blueprint from "@/assets/case-blueprint.jpg";
import rendering from "@/assets/case-rendering.jpg";
import construction from "@/assets/case-construction.jpg";
import caseBefore from "@/assets/case-before-blackhawk.jpg";
import heroDriveways from "@/assets/hero-driveways.jpg";
import heroLandscape from "@/assets/hero-landscape-design.jpg";
import heroPools from "@/assets/hero-pools.jpg";
import heroPatios from "@/assets/hero-patios.jpg";
import heroKitchens from "@/assets/hero-outdoor-kitchens.jpg";
import heroPergolas from "@/assets/hero-pergolas.jpg";
import syntheticLawn from "@/assets/service-synthetic-lawn.jpg";
import heroReel from "@/assets/dpg-hero-reel.mp4.asset.json";
import daveAwards from "@/assets/dave-garcia-awards.png.asset.json";
import { servicePages } from "@/lib/service-pages";
import { caseStudies } from "@/lib/case-studies";

export type SiteMediaDefinition = { key: string; page: string; label: string; fallback: string; alt: string; order: number; kind?: "image" | "video" | undefined };

const d = (key: string, page: string, label: string, fallback: string, alt: string, order: number, kind?: "image" | "video"): SiteMediaDefinition => ({ key, page, label, fallback, alt, order, kind });

export const siteMediaDefinitions: SiteMediaDefinition[] = [
  d("home.hero", "Homepage", "Main image", hero, "Modern Bay Area pool and outdoor kitchen at dusk", 1),
  d("home.hero.video", "Homepage", "Hero background video", heroReel.url, "Cinematic flyover of DPG outdoor living spaces", 4, "video"),
  d("home.recognition-portrait", "Homepage", "Founder awards portrait", daveAwards.url, "DPG founder Dave Garcia holding four NARI remodeling awards", 2),
  d("home.visualizer", "Homepage", "Visualizer feature", visualizer, "Landscape blueprint transitioning into a finished outdoor environment", 3),
  d("before-after.before", "Homepage", "Transformation before", before, "Backyard before the DPG transformation", 5),
  d("before-after.after", "Homepage", "Transformation after", after, "Completed backyard transformation", 6),
  d("services.hero", "Services", "Services page main image", pool, "Custom pool and patio", 1),
  d("service.driveways.card", "Services", "Driveways card", driveway, "Paver driveway", 2),
  d("service.landscape-design.card", "Services", "Landscape Design card", landscape, "Designed landscape", 3),
  d("service.patios-pool-decks.card", "Services", "Patios & Pool Decks card", kitchen, "Outdoor patio", 4),
  d("service.pools.card", "Services", "Pools card", pool, "Custom pool", 5),
  d("service.outdoor-kitchens.card", "Services", "Outdoor Kitchens card", kitchen, "Outdoor kitchen", 6),
  d("service.pergolas.card", "Services", "Pergolas & Structures card", lafayette, "Pergola and terrace", 7),
  d("service.synthetic-lawns.card", "Services", "Synthetic Lawns card", syntheticLawn, "Synthetic lawn at a modern Bay Area residence", 8),
  d("driveways.hero", "Service pages", "Driveways main image", heroDriveways, "Luxury paver driveway", 1),
  d("landscape-design.hero", "Service pages", "Landscape Design main image", heroLandscape, "Designed residential landscape", 2),
  d("pools.hero", "Service pages", "Pools main image", heroPools, "Custom modern pool and spa", 3),
  d("patios-pool-decks.hero", "Service pages", "Patios main image", heroPatios, "Paver patio and pool deck", 4),
  d("outdoor-kitchens.hero", "Service pages", "Outdoor Kitchens main image", heroKitchens, "Luxury outdoor kitchen", 5),
  d("pergolas.hero", "Service pages", "Pergolas main image", heroPergolas, "Modern pergola", 6),
  d("synthetic-lawns.hero", "Service pages", "Synthetic Lawns main image", syntheticLawn, "Synthetic lawn and drought-conscious landscape", 7),
  d("portfolio.hero", "Portfolio", "Portfolio main image", blackhawk, "Blackhawk outdoor living project", 1),
  d("project.blackhawk-residence.hero", "Case studies", "Blackhawk Residence main image", blackhawk, "Blackhawk residence pool and terrace", 1),
  d("project.danville-transformation.hero", "Case studies", "Danville Transformation main image", after, "Danville backyard transformation", 2),
  d("project.lafayette-retreat.hero", "Case studies", "Lafayette Retreat main image", lafayette, "Lafayette patio and pergola", 3),
  d("case-stage.before", "Case studies", "Shared before stage", caseBefore, "Property before construction", 4),
  d("case-stage.blueprint", "Case studies", "Shared blueprint stage", blueprint, "Outdoor living blueprint", 5),
  d("case-stage.rendering", "Case studies", "Shared concept rendering", rendering, "Outdoor living concept rendering", 6),
  d("case-stage.construction", "Case studies", "Shared construction stage", construction, "Outdoor living project under construction", 7),
  d("about.hero", "About", "About page main image", landscape, "Mature Bay Area landscape", 1),
  d("about.story", "About", "Founder and company story", driveway, "DPG craftsmanship at a residence", 2),
  d("process.hero", "Process", "Process page main image", visualizer, "Blueprint transitioning into a finished environment", 1),
  d("financing.hero", "Financing", "Financing page main image", kitchen, "Outdoor kitchen and entertaining space", 1),
  ...servicePages.flatMap((page) => page.gallery.map((item, index) => d(`service.${page.slug.slice(1)}.gallery.${index + 1}`, "Service galleries", `${page.name} gallery ${index + 1}`, item.image, item.alt, index + 1))),
  ...caseStudies.flatMap((study) => [
    ...study.stages.map((item, index) => d(`project.${study.slug}.stage.${index + 1}`, "Case study stages", `${study.title} — ${item.label}`, item.image, `${study.title} — ${item.label}`, index + 1)),
    ...study.gallery.map((item, index) => d(`project.${study.slug}.gallery.${index + 1}`, "Case study galleries", `${study.title} gallery ${index + 1}`, item.image, item.alt, index + 1)),
  ]),
];

export const siteMediaDefinitionByKey = Object.fromEntries(siteMediaDefinitions.map((item) => [item.key, item]));