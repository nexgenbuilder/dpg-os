import {
  Award,
  Building2,
  Compass,
  Home,
  Landmark,
  Layers3,
  Leaf,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  Waves,
  Sprout,
} from "lucide-react";

import drivewayImage from "@/assets/service-driveway.jpg";
import landscapeImage from "@/assets/service-landscape.jpg";
import kitchenImage from "@/assets/service-kitchen.jpg";
import poolImage from "@/assets/service-pool.jpg";
import afterImage from "@/assets/transformation-after.jpg";
import blackhawkImage from "@/assets/project-blackhawk.jpg";
import lafayetteImage from "@/assets/project-lafayette.jpg";
import syntheticLawnImage from "@/assets/service-synthetic-lawn.jpg";

export const PHONE_DISPLAY = "(925) 239-5645";
export const PHONE_HREF = "tel:+19252395645";

export const navItems = [
  { label: "Services", to: "/services" },
  { label: "Portfolio", to: "/portfolio" },
  { label: "Process", to: "/process" },
  { label: "About", to: "/about" },
  { label: "Financing", to: "/financing" },
  { label: "DPG Journal", to: "/journal" },
] as const;

export const metrics = [
  { value: "30+", label: "Years of Experience", icon: Award },
  { value: "3,500+", label: "Projects Completed", icon: Users },
  { value: "28 MILLION", label: "Pavers Installed", icon: Layers3 },
  { value: "99%", label: "Client Satisfaction", icon: Star },
  { value: "AWARD WINNING", label: "Design & Construction", icon: ShieldCheck },
];

export const services = [
  {
    name: "Driveways",
    description: "Durable. Beautiful. Built to last.",
    detail:
      "Paver and concrete driveways engineered for Bay Area soil, drainage and daily use—finished with edges and detailing that lift the entire property.",
    image: drivewayImage,
    icon: Layers3,
  },
  {
    name: "Landscape Design",
    description: "Inspired spaces for every property.",
    detail:
      "Planting, grading, lighting and hardscape composed as one design so the property reads as a single, intentional environment.",
    image: landscapeImage,
    icon: Leaf,
  },
  {
    name: "Patios & Pool Decks",
    description: "Expand your living space outdoors.",
    detail:
      "Entertaining surfaces built for comfort underfoot and long-term stability, with materials selected for texture, heat and character.",
    image: kitchenImage,
    icon: Landmark,
  },
  {
    name: "Pools",
    description: "Custom pools built for your lifestyle.",
    detail:
      "Custom pools, spas and water features designed alongside the surrounding deck, landscape and lighting rather than added afterward.",
    image: poolImage,
    icon: Waves,
  },
  {
    name: "Outdoor Kitchens",
    description: "Cook. Entertain. Create memories.",
    detail:
      "Full outdoor kitchens with weather-rated cabinetry, stone surfaces and layouts planned around how you actually host.",
    image: kitchenImage,
    icon: Building2,
  },
  {
    name: "Synthetic Lawns",
    description: "Durable. Water-wise. Versatile.",
    detail: "Premium synthetic lawns designed for year-round use, meaningful water savings and an allergy-friendly outdoor surface.",
    image: syntheticLawnImage,
    icon: Sprout,
  },
  {
    name: "Pergolas & Structures",
    description: "Shade. Style. Function.",
    detail:
      "Pergolas, cabanas and shade structures that anchor the yard architecturally and make the space usable across more of the year.",
    image: lafayetteImage,
    icon: Home,
  },
];

export const principles = [
  { label: "Award-Winning Craftsmanship", icon: Award },
  { label: "Premium Materials", icon: Sparkles },
  { label: "Design + Build Under One Roof", icon: Home },
  { label: "Industry-Leading Warranties", icon: ShieldCheck },
  { label: "30+ Years Experience", icon: Users },
  { label: "Proven Process", icon: Compass },
];

export const projects = [
  {
    title: "Blackhawk Residence",
    slug: "blackhawk-residence",
    type: "Pools",
    location: "Blackhawk, California",
    tags: "Pool · Pavers · Outdoor Kitchen",
    summary:
      "A sloped estate yard rebuilt around a custom pool, terraced pavers and a full outdoor kitchen.",
    image: blackhawkImage,
  },
  {
    title: "Danville Transformation",
    slug: "danville-transformation",
    type: "Landscapes",
    location: "Danville, California",
    tags: "Landscape · Pool · Lighting",
    summary:
      "A complete property-to-destination transformation with pool, patio, kitchen and landscape design.",
    image: afterImage,
  },
  {
    title: "Lafayette Retreat",
    slug: "lafayette-retreat",
    type: "Patios",
    location: "Lafayette, California",
    tags: "Patio · Pergola · Landscape",
    summary:
      "A shaded entertaining terrace with a custom pergola and layered evening lighting.",
    image: lafayetteImage,
  },
];

export const processSteps = [
  {
    number: "01",
    title: "Discover",
    details: "Goals · Budget\nSite evaluation",
    body: "We walk the property, listen to how you want to use it, and align on scope and investment before a single line is drawn.",
  },
  {
    number: "02",
    title: "Design",
    details: "Plans · Materials\nVisualization",
    body: "Concept plans, material selections and visualizations bring the vision into focus so nothing is left to imagination.",
  },
  {
    number: "03",
    title: "Plan",
    details: "Scope · Budget\nScheduling",
    body: "Final scope, permitting, engineering and schedule are locked in—one contract, one accountable team.",
  },
  {
    number: "04",
    title: "Build",
    details: "Expert installation\nProject management",
    body: "Our own crews execute the build with a dedicated project manager and consistent communication throughout.",
  },
  {
    number: "05",
    title: "Deliver",
    details: "Final walkthrough\nOngoing support",
    body: "A detailed walkthrough, care guidance and warranty support carry the project beyond completion.",
  },
];

export const portfolioFilters = [
  "All",
  "Pools",
  "Driveways",
  "Landscapes",
  "Patios",
  "Outdoor Kitchens",
];
