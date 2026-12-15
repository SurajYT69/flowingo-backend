import { ChartLine, Columns3, Compass, Flag, ListChecks, Plus, Sparkles } from "lucide-react";

export type NavKey = "creators" | "suggestions" | "lists" | "pipeline" | "campaigns";
export const NAV: { label: string; items: { href: string; label: string; icon: React.ElementType; count?: NavKey; match: (p: string) => boolean }[] }[] = [
  { label: "Find", items: [
    { href: "/", label: "Discover", icon: Compass, count: "creators", match: (p) => p === "/" || p.startsWith("/creator") },
    { href: "/suggestions/", label: "Suggestions", icon: Sparkles, count: "suggestions", match: (p) => p.startsWith("/suggestions") },
    { href: "/add/", label: "Add creators", icon: Plus, match: (p) => p.startsWith("/add") },
  ] },
  { label: "Work", items: [
    { href: "/lists/", label: "Shortlists", icon: ListChecks, count: "lists", match: (p) => p.startsWith("/lists") },
    { href: "/pipeline/", label: "Pipeline", icon: Columns3, count: "pipeline", match: (p) => p.startsWith("/pipeline") },
    { href: "/campaigns/", label: "Campaigns", icon: Flag, count: "campaigns", match: (p) => p.startsWith("/campaigns") },
  ] },
  { label: "Manage", items: [{ href: "/account/", label: "My account", icon: ChartLine, match: (p) => p.startsWith("/account") }] },
];
