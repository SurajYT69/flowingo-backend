import { BriefcaseBusiness, CalendarDays, ChartColumn, House, Link as LinkIcon, MessageCircle, Settings, Users } from "lucide-react";

export type CountKey = "home" | "messages";

export interface NavItem {
  key: string;
  href: string;
  label: string;
  /** Shorter word for the narrow tablet menu. */
  short?: string;
  /** One line for the phone's More page. */
  about: string;
  icon: React.ElementType;
  count?: CountKey;
  /** Only for people who manage accounts for clients (useHasClients). */
  clients?: boolean;
  match: (p: string) => boolean;
}

const at = (...roots: string[]) => (p: string) => roots.some((r) => p === r || p.startsWith(r + "/"));

/* Eight places, grouped by what people want to do (Suraj, 25 Dec 2026). Every old address still opens the right one:
   /analytics, /competitors and /profile-check are Results; /discover, /lists, /pipeline, /campaigns, /add and /suggestions are Creators; /reports and /audits are Clients. */
export const MAIN: NavItem[] = [
  { key: "home", href: "/", label: "Home", about: "What needs you today", icon: House, count: "home", match: (p) => p === "/" },
  { key: "messages", href: "/automations/", label: "Messages", about: "Inbox, auto-replies, comments", icon: MessageCircle, count: "messages", match: at("/automations") },
  { key: "planner", href: "/planner/", label: "Planner", about: "Your week, new posts, approval", icon: CalendarDays, match: at("/planner") },
  { key: "results", href: "/analytics/", label: "Results", about: "Overview, competitors, profile check", icon: ChartColumn, match: at("/analytics", "/competitors", "/profile-check", "/account") },
];
export const OTHER: NavItem[] = [
  { key: "creators", href: "/discover/", label: "Creators", about: "Find, save and run campaigns", icon: Users, match: at("/discover", "/creator", "/suggestions", "/add", "/lists", "/pipeline", "/campaigns") },
  { key: "clients", href: "/clients/", label: "Clients", about: "Reports and profile checks", icon: BriefcaseBusiness, clients: true, match: at("/clients", "/reports", "/audits") },
  { key: "bio", href: "/bio/", label: "Link in bio", short: "Link", about: "Your page behind the link", icon: LinkIcon, match: at("/bio") },
];
export const SETTINGS: NavItem = { key: "settings", href: "/settings/", label: "Settings", about: "Accounts, team and limits", icon: Settings, match: at("/settings") };

export const ALL_NAV_ITEMS: NavItem[] = [...MAIN, ...OTHER, SETTINGS];
