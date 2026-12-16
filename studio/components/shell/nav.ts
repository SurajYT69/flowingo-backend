import { BarChart3, CalendarDays, Columns3, Compass, Flag, House, ListChecks, MessageCircle, Plus, Settings, Sparkles, Swords } from "lucide-react";

export type NavKey = "creators" | "suggestions" | "lists" | "pipeline" | "campaigns" | "review" | "alerts" | "rules";
export const NAV: { label: string; items: { href: string; label: string; icon: React.ElementType; count?: NavKey; dot?: NavKey; match: (p: string) => boolean }[] }[] = [
  { label: "", items: [{ href: "/", label: "Home", icon: House, match: (p) => p === "/" }] },
  { label: "Grow", items: [
    { href: "/analytics/", label: "Analytics", icon: BarChart3, match: (p) => p.startsWith("/analytics") || p.startsWith("/account") },
    { href: "/planner/", label: "Planner", icon: CalendarDays, count: "review", match: (p) => p.startsWith("/planner") },
    { href: "/competitors/", label: "Competitors", icon: Swords, dot: "alerts", match: (p) => p.startsWith("/competitors") },
  ] },
  { label: "Creators", items: [
    { href: "/discover/", label: "Discover", icon: Compass, count: "creators", match: (p) => p.startsWith("/discover") || p.startsWith("/creator") },
    { href: "/suggestions/", label: "Suggestions", icon: Sparkles, count: "suggestions", match: (p) => p.startsWith("/suggestions") },
    { href: "/add/", label: "Add creators", icon: Plus, match: (p) => p.startsWith("/add") },
    { href: "/lists/", label: "Shortlists", icon: ListChecks, count: "lists", match: (p) => p.startsWith("/lists") },
    { href: "/pipeline/", label: "Pipeline", icon: Columns3, count: "pipeline", match: (p) => p.startsWith("/pipeline") },
    { href: "/campaigns/", label: "Campaigns", icon: Flag, count: "campaigns", match: (p) => p.startsWith("/campaigns") },
  ] },
  { label: "Engage", items: [{ href: "/automations/", label: "Automations", icon: MessageCircle, count: "rules", match: (p) => p.startsWith("/automations") }] },
  { label: "Workspace", items: [{ href: "/settings/", label: "Settings", icon: Settings, match: (p) => p.startsWith("/settings") }] },
];
