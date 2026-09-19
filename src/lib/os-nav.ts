import type { LucideIcon } from "lucide-react";
import {
  Bell,
  Bot,
  Boxes,
  Building2,
  Calculator,
  CalendarCheck,
  DollarSign,
  FileText,
  Images,
  Palette,
  Gauge,
  Handshake,
  HardHat,
  MapPin,
  MessagesSquare,
  Network,
  Package,
  Settings,
  Target,
  Users,
  Wrench,
} from "lucide-react";

export type AppRole =
  | "owner_admin"
  | "business_development"
  | "sales_rep"
  | "project_manager"
  | "accounting"
  | "estimator"
  | "field";

export const ROLE_LABELS: Record<AppRole, string> = {
  owner_admin: "Owner / Admin",
  business_development: "Business Development",
  sales_rep: "Sales Representative",
  project_manager: "Project Manager",
  accounting: "Accounting / Office",
  estimator: "Estimator",
  field: "Field Employee",
};

export type NavItem = {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Roles allowed to see the item. Empty means everyone. */
  roles?: AppRole[];
};

export type NavGroup = {
  title: string;
  items: NavItem[];
};

const ALL_BUT_FIELD: AppRole[] = [
  "owner_admin",
  "business_development",
  "sales_rep",
  "project_manager",
  "accounting",
  "estimator",
];

const ESTIMATING_ROLES: AppRole[] = [
  "owner_admin",
  "estimator",
  "project_manager",
  "sales_rep",
  "business_development",
];

export const navGroups: NavGroup[] = [
  {
    title: "Command Center",
    items: [
      { label: "Dashboard", to: "/os", icon: Gauge },
      { label: "Notifications", to: "/os/notifications", icon: Bell },
    ],
  },
  {
    title: "CRM",
    items: [
      { label: "Leads", to: "/os/leads", icon: Target, roles: ALL_BUT_FIELD },
      { label: "Opportunities", to: "/os/opportunities", icon: Handshake, roles: ALL_BUT_FIELD },
      { label: "Contacts", to: "/os/contacts", icon: Users, roles: ALL_BUT_FIELD },
      { label: "Companies", to: "/os/companies", icon: Building2, roles: ALL_BUT_FIELD },
      { label: "Relationships", to: "/os/relationships", icon: Network, roles: ALL_BUT_FIELD },
    ],
  },
  {
    title: "Estimating",
    items: [
      { label: "Bid Development", to: "/os/estimating", icon: Calculator, roles: ESTIMATING_ROLES },
      { label: "Properties", to: "/os/properties", icon: MapPin, roles: ALL_BUT_FIELD },
      { label: "Materials", to: "/os/materials", icon: Package, roles: ESTIMATING_ROLES },
      { label: "Labor & Subs", to: "/os/labor", icon: Wrench, roles: ESTIMATING_ROLES },
    ],
  },
  {
    title: "Operations",
    items: [
      { label: "Projects", to: "/os/projects", icon: HardHat },
      { label: "Inventory", to: "/os/inventory", icon: Boxes },
      {
        label: "Financials",
        to: "/os/financials",
        icon: DollarSign,
        roles: ["owner_admin", "accounting", "project_manager"],
      },
      { label: "Tasks", to: "/os/tasks", icon: CalendarCheck },
      { label: "Communications", to: "/os/communications", icon: MessagesSquare, roles: ALL_BUT_FIELD },
    ],
  },
  {
    title: "Intelligence",
    items: [
      
      { label: "Reports", to: "/os/reports", icon: Gauge, roles: ALL_BUT_FIELD },
      { label: "Ask DPG", to: "/os/ask", icon: Bot },
      {
        label: "Blog CMS",
        to: "/os/blog",
        icon: FileText,
        roles: ["owner_admin", "business_development", "accounting"],
      },
      {
        label: "Website Media",
        to: "/os/media",
        icon: Images,
        roles: ["owner_admin", "business_development", "accounting"],
      },
      { label: "Website Appearance", to: "/os/appearance", icon: Palette, roles: ["owner_admin"] },
      { label: "Admin", to: "/os/admin", icon: Settings, roles: ["owner_admin"] },
    ],
  },
];

export function canSee(item: NavItem, roles: AppRole[]): boolean {
  if (!item.roles || item.roles.length === 0) return true;
  return item.roles.some((role) => roles.includes(role));
}
