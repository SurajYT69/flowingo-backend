"use client";
import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { AudioLines, CalendarPlus, ClipboardCheck, FileText, Flag, Globe, ListChecks, MessageCircle, MessageCirclePlus, ShieldAlert, Plug, Swords, UserPlus } from "lucide-react";
import { ALL_NAV_ITEMS } from "./nav";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Avatar } from "@/components/ui/avatar";
import { img } from "@/lib/api";
import { useAllCreators, useCampaigns, useLists } from "@/lib/queries";
import { compact } from "@/lib/format";
import { useCanEdit, useHasClients } from "@/lib/v2";

let open = false;
const subs = new Set<() => void>();
export const setPalette = (v: boolean) => { open = v; subs.forEach((f) => f()); };
const sub = (f: () => void) => (subs.add(f), () => subs.delete(f));

/** What the places were called before. People keep searching for the old name. */
const OLD: Record<string, string> = { home: "dashboard today", messages: "automations rules leads dm", planner: "calendar content", results: "analytics insights numbers", creators: "discover suggestions influencers", clients: "audits client reports", bio: "link page", settings: "members invite limits" };
const PAGES = [
  ...ALL_NAV_ITEMS.map((i) => ({ href: i.href, label: i.label, icon: i.icon, words: `${i.about} ${OLD[i.key] || ""}`, clients: i.clients })),
  { href: "/competitors/", label: "Competitors", icon: Swords, words: "results rivals compare" },
  { href: "/profile-check/", label: "Profile check", icon: ClipboardCheck, words: "results audit score fix" },
  { href: "/lists/", label: "Saved creators", icon: ListChecks, words: "shortlists pipeline stage" },
  { href: "/campaigns/", label: "Campaigns", icon: Flag, words: "creators deliverables" },
];
const ACTIONS = [
  { label: "Plan a post", edit: true, href: "/planner/?new=1", icon: CalendarPlus, words: "add create schedule new" },
  { label: "Answer waiting messages", href: "/automations/?tab=inbox", icon: MessageCircle, words: "chat dm inbox reply conversation" },
  { label: "New auto-reply", edit: true, href: "/automations/?tab=rules&new=1", icon: MessageCirclePlus, words: "rule automation comment link dm template" },
  { label: "Check comments", href: "/automations/?tab=comments", icon: ShieldAlert, words: "filter hide spam abuse" },
  { label: "Check my profile", href: "/profile-check/", icon: ClipboardCheck, words: "audit score" },
  { label: "Send a monthly report", href: "/reports/", icon: FileText, words: "client pdf link share logo" },
  { label: "Change my Link in bio", href: "/bio/", icon: Globe, words: "bio links whatsapp upi website" },
  { label: "How my brand talks", href: "/planner/?voice=1", icon: AudioLines, words: "voice tone language hinglish ai" },
  { label: "Follow a competitor", edit: true, href: "/competitors/?add=1", icon: Swords, words: "add rival track" },
  { label: "Add creators by @name", edit: true, href: "/discover/?add=1", icon: UserPlus, words: "import sheet csv many" },
  { label: "Connect an Instagram account", edit: true, href: "/settings/", icon: Plug, words: "meta facebook login" },
];

/** Every typed word has to stand in the entry. The kit's own guess matches scattered letters, so "tara" would find "New auto-reply". */
const match = (value: string, search: string) => {
  const v = value.toLowerCase(), words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const has = (w: string) => v.includes(w) || (w.length > 3 && w.endsWith("s") && v.includes(w.slice(0, -1))); // "rules" finds "rule"
  return words.every(has) ? (v.split(" ").some((x) => x.startsWith(words[0])) ? 1 : 0.5) : 0;
};

export function CommandPalette() {
  const isOpen = useSyncExternalStore(sub, () => open, () => false);
  const router = useRouter();
  // Only read the creators once somebody searches, not on every page.
  const creators = useAllCreators(isOpen);
  const lists = useLists(isOpen);
  const camps = useCampaigns(isOpen);
  const clients = useHasClients(), canEdit = useCanEdit();
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette(!open); } };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);
  const go = (href: string) => { setPalette(false); router.push(href); };
  return (
    <CommandDialog open={isOpen} onOpenChange={setPalette} title="Search" description="Find a creator, a list, a campaign or a page">
      <Command filter={match}>
      <div className="flex items-center"><div className="min-w-0 flex-1"><CommandInput placeholder="A creator, a list or a page" /></div><button type="button" onClick={() => setPalette(false)} className="mr-1 h-11 rounded-lg px-3 text-body font-medium text-brand outline-none focus-visible:ring-2 focus-visible:ring-ring sm:hidden">Close</button></div>
      <CommandList className="p-1">
        <CommandEmpty>Nothing found</CommandEmpty>
        <CommandGroup heading="Do something">
          {ACTIONS.filter((a) => canEdit || !a.edit).map((a) => <CommandItem key={a.href} value={"action " + a.label + " " + a.words} onSelect={() => go(a.href)}><a.icon />{a.label}</CommandItem>)}
        </CommandGroup>
        <CommandGroup heading="Pages">
          {PAGES.filter((p) => clients || !("clients" in p && p.clients)).map((p) => <CommandItem key={p.href} value={"page " + p.label + " " + p.words} onSelect={() => go(p.href)}><p.icon />{p.label}</CommandItem>)}
        </CommandGroup>
        <CommandGroup heading="Creators">
          {(creators.data?.results || []).map((c) => (
            <CommandItem key={c.username} value={`creator ${c.username} ${c.name}`} onSelect={() => go(`/creator/?u=${encodeURIComponent(c.username)}`)}>
              <Avatar src={img(c.picture)} name={c.name || c.username} size={28} />
              <span className="truncate">{c.name || c.username}</span><span className="truncate text-muted-foreground">@{c.username}</span>
              <span className="ml-auto text-micro text-muted-foreground tnum">{compact(c.followers)}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        {!!lists.data?.length && <CommandGroup heading="Lists">
          {lists.data.map((l) => <CommandItem key={l.id} value={"list " + l.name + " " + l.client} onSelect={() => go(`/lists/?id=${l.id}`)}><ListChecks />{l.name}<span className="text-muted-foreground">{l.client}</span></CommandItem>)}
        </CommandGroup>}
        {!!camps.data?.length && <CommandGroup heading="Campaigns">
          {camps.data.map((c) => <CommandItem key={c.id} value={"campaign " + c.name + " " + c.client} onSelect={() => go(`/campaigns/?id=${c.id}`)}><Flag />{c.name}<span className="text-muted-foreground">{c.client}</span></CommandItem>)}
        </CommandGroup>}
      </CommandList>
      </Command>
    </CommandDialog>
  );
}
