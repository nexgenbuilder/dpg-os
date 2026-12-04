import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  Bell,
  Bot,
  Building2,
  CalendarCheck,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Clock,
  DollarSign,
  FileSignature,
  FileText,
  Images,
  Palette,
  Gauge,
  Handshake,
  HardHat,
  Home,
  MapPin,
  MessageCircle,
  MessagesSquare,
  Network,
  Package,
  Settings,
  Target,
  Users,
  Workflow,
  Wrench,
} from "lucide-react";

export type AppRole =
  | "owner_admin"
  | "admin"
  | "business_development"
  | "sales_rep"
  | "project_manager"
  | "accounting"
  | "estimator"
  | "field";

export const ROLE_LABELS: Record<AppRole, string> = {
  owner_admin: "Owner (Super Admin)",
  admin: "Admin",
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
  collapsible?: boolean;
  items: NavItem[];
};

const ALL_BUT_FIELD: AppRole[] = [
  "owner_admin",
  "admin",
  "business_development",
  "sales_rep",
  "project_manager",
  "accounting",
  "estimator",
];

const ESTIMATING_ROLES: AppRole[] = [
  "owner_admin",
  "admin",
  "estimator",
  "project_manager",
  "sales_rep",
  "business_development",
];

export const navGroups: NavGroup[] = [
  {
    title: "Daily work",
    items: [
      { label: "Home", to: "/os", icon: Home },
      { label: "Leads", to: "/os/leads", icon: Target, roles: ALL_BUT_FIELD },
      { label: "Sales pipeline", to: "/os/opportunities", icon: Handshake, roles: ALL_BUT_FIELD },
      { label: "Proposal Studio", to: "/os/proposals", icon: FileSignature },
      { label: "Approvals", to: "/os/approvals", icon: CheckCircle2 },
      { label: "Projects", to: "/os/projects", icon: HardHat },
      { label: "Work Orders", to: "/os/work-orders", icon: ClipboardList },
      { label: "Blockers", to: "/os/blockers", icon: AlertTriangle },
      { label: "Tasks", to: "/os/tasks", icon: CalendarCheck },
      { label: "Messages", to: "/os/messages", icon: MessageCircle },
      { label: "Media Studio", to: "/os/media", icon: Images },
    ],
  },
  {
    title: "Contacts & properties",
    collapsible: true,
    items: [
      { label: "Contacts", to: "/os/contacts", icon: Users, roles: ALL_BUT_FIELD },
      { label: "Companies", to: "/os/companies", icon: Building2, roles: ALL_BUT_FIELD },
      { label: "Relationships", to: "/os/relationships", icon: Network, roles: ALL_BUT_FIELD },
      { label: "Properties", to: "/os/properties", icon: MapPin, roles: ALL_BUT_FIELD },
    ],
  },
  {
    title: "Costs & resources",
    collapsible: true,
    items: [
      { label: "Materials", to: "/os/materials", icon: Package, roles: ESTIMATING_ROLES },
      { label: "Labor & subcontractors", to: "/os/labor", icon: Wrench, roles: ESTIMATING_ROLES },
      {
        label: "Payroll & Timesheets",
        to: "/os/payroll",
        icon: Clock,
        roles: ["owner_admin", "admin", "accounting", "project_manager"],
      },
      {
        label: "Financials",
        to: "/os/financials",
        icon: DollarSign,
        roles: ["owner_admin", "admin", "accounting", "project_manager"],
      },
    ],
  },
  {
    title: "Reports & tools",
    collapsible: true,
    items: [
      { label: "Library", to: "/os/library", icon: BookOpen },
      { label: "SOPs", to: "/os/sops", icon: BookOpen },
      { label: "Reports", to: "/os/reports", icon: Gauge, roles: ALL_BUT_FIELD },
      { label: "Agent Center", to: "/os/agents", icon: Network },
      { label: "Ask DPG (legacy)", to: "/os/ask", icon: Bot },
      {
        label: "Communications",
        to: "/os/communications",
        icon: MessagesSquare,
        roles: ALL_BUT_FIELD,
      },
      { label: "Notifications", to: "/os/notifications", icon: Bell },
    ],
  },
  {
    title: "Website & settings",
    collapsible: true,
    items: [
      {
        label: "Blog posts",
        to: "/os/blog",
        icon: FileText,
        roles: ["owner_admin", "admin", "business_development", "accounting"],
      },
      { label: "Automation Center", to: "/os/automations", icon: Workflow, roles: ["owner_admin", "admin"] },
      { label: "Team & Permissions", to: "/os/admin", icon: Settings, roles: ["owner_admin", "admin"] },
    ],
  },
];

export function canSee(item: NavItem, roles: AppRole[]): boolean {
  if (!item.roles || item.roles.length === 0) return true;
  return item.roles.some((role) => roles.includes(role));
}