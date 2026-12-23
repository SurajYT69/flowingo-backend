import { BarChart3, CalendarDays, ClipboardCheck, Compass, FileText, Flag, Globe, House, ListChecks, Columns3, MessageCircle, Settings, Swords } from "lucide-react";

export type NavKey = "review" | "alerts" | "messages";

export interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
  count?: NavKey;
  match: (p: string) => boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

// 7-item top-level IA: Home, Analytics, Planner, Competitors, Messages, Creators group, Settings.
// Suggestions and Add creators live inside Discover as tabs/buttons while staying reachable by URL.
export const NAV: NavGroup[] = [
  {
    label: "",
    items: [
      { href: "/", label: "Home", icon: House, match: (p) => p === "/" },
      { href: "/analytics/", label: "Analytics", icon: BarChart3, match: (p) => p.startsWith("/analytics") || p.startsWith("/account") },
      { href: "/planner/", label: "Planner", icon: CalendarDays, count: "review", match: (p) => p.startsWith("/planner") },
      { href: "/competitors/", label: "Competitors", icon: Swords, count: "alerts", match: (p) => p.startsWith("/competitors") },
      { href: "/automations/", label: "Messages", icon: MessageCircle, count: "messages", match: (p) => p.startsWith("/automations") },
      { href: "/bio/", label: "Link in bio", icon: Globe, match: (p) => p.startsWith("/bio") },
    ],
  },
  {
    label: "Clients",
    items: [
      { href: "/audits/", label: "Audits", icon: ClipboardCheck, match: (p) => p.startsWith("/audits") },
      { href: "/reports/", label: "Client reports", icon: FileText, match: (p) => p.startsWith("/reports") },
    ],
  },
  {
    label: "Creators",
    items: [
      { href: "/discover/", label: "Discover", icon: Compass, match: (p) => p.startsWith("/discover") || p.startsWith("/creator") || p.startsWith("/suggestions") || p.startsWith("/add") },
      { href: "/lists/", label: "Shortlists", icon: ListChecks, match: (p) => p.startsWith("/lists") },
      { href: "/pipeline/", label: "Pipeline", icon: Columns3, match: (p) => p.startsWith("/pipeline") },
      { href: "/campaigns/", label: "Campaigns", icon: Flag, match: (p) => p.startsWith("/campaigns") },
    ],
  },
  {
    label: "",
    items: [
      { href: "/settings/", label: "Settings", icon: Settings, match: (p) => p.startsWith("/settings") },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV.flatMap((g) => g.items);

export function pageTitleForPath(path: string): string {
  if (path === "/") return "Home";
  if (path.startsWith("/analytics") || path.startsWith("/account")) return "Analytics";
  if (path.startsWith("/planner")) return "Planner";
  if (path.startsWith("/competitors")) return "Competitors";
  if (path.startsWith("/automations")) return "Messages";
  if (path.startsWith("/bio")) return "Link in bio";
  if (path.startsWith("/audits")) return "Audits";
  if (path.startsWith("/reports")) return "Client reports";
  if (path.startsWith("/discover")) return "Discover";
  if (path.startsWith("/suggestions")) return "Discover";
  if (path.startsWith("/add")) return "Add creators";
  if (path.startsWith("/creator")) return "Creator";
  if (path.startsWith("/lists")) return "Shortlists";
  if (path.startsWith("/pipeline")) return "Pipeline";
  if (path.startsWith("/campaigns")) return "Campaigns";
  if (path.startsWith("/settings")) return "Settings";
  return "Flowingo";
}
