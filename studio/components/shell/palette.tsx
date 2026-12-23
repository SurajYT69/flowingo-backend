"use client";
import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { AudioLines, CalendarPlus, ClipboardCheck, FileText, Flag, Globe, ListChecks, MessageCircle, MessageCirclePlus, ShieldAlert, Plug, Swords, UserPlus } from "lucide-react";
import { NAV } from "./nav";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Avatar } from "@/components/ui/avatar";
import { img } from "@/lib/api";
import { useAllCreators, useCampaigns, useLists } from "@/lib/queries";
import { compact } from "@/lib/format";

let open = false;
const subs = new Set<() => void>();
export const setPalette = (v: boolean) => { open = v; subs.forEach((f) => f()); };
const sub = (f: () => void) => (subs.add(f), () => subs.delete(f));

const pages = NAV.flatMap((g) => g.items).concat([
  { href: "/suggestions/", label: "Suggestions", icon: UserPlus, match: () => false },
  { href: "/add/", label: "Add creators", icon: UserPlus, match: () => false },
]);
const ACTIONS = [
  { label: "Plan a new post", href: "/planner/?new=1", icon: CalendarPlus, words: "add create schedule" },
  { label: "Open the inbox", href: "/automations/?tab=inbox", icon: MessageCircle, words: "chat dm reply conversation unanswered" },
  { label: "Check flagged comments", href: "/automations/?tab=comments", icon: ShieldAlert, words: "comment shield hide spam abuse moderation" },
  { label: "New DM rule from a template", href: "/automations/#templates", icon: MessageCirclePlus, words: "automation comment reply" },
  { label: "Audit an account", href: "/audits/", icon: ClipboardCheck, words: "score check profile client" },
  { label: "Make a client report", href: "/reports/", icon: FileText, words: "monthly pdf link share logo" },
  { label: "Edit the link-in-bio page", href: "/bio/", icon: Globe, words: "links whatsapp upi website page" },
  { label: "Edit the brand voice", href: "/planner/?voice=1", icon: AudioLines, words: "tone language hinglish words avoid ai" },
  { label: "Track a competitor", href: "/competitors/", icon: Swords, words: "add rival" },
  { label: "Add creators by handle", href: "/add/", icon: UserPlus, words: "import sheet csv" },
  { label: "Connect an Instagram account", href: "/settings/", icon: Plug, words: "meta login account" },
];

export function CommandPalette() {
  const isOpen = useSyncExternalStore(sub, () => open, () => false);
  const router = useRouter();
  const creators = useAllCreators();
  const lists = useLists();
  const camps = useCampaigns();
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette(!open); } };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);
  const go = (href: string) => { setPalette(false); router.push(href); };
  return (
    <CommandDialog open={isOpen} onOpenChange={setPalette} title="Jump to" description="Find a creator, a list, a campaign or a page" className="rounded-2xl! shadow-lg sm:max-w-[560px]">
      <Command className="rounded-2xl">
      <CommandInput placeholder="Creator, list, campaign or page…" />
      <CommandList className="max-h-[380px] p-1">
        <CommandEmpty>Nothing found.</CommandEmpty>
        <CommandGroup heading="Actions">
          {ACTIONS.map((a) => <CommandItem key={a.href} value={"action " + a.label + " " + a.words} onSelect={() => go(a.href)} className="h-9 rounded-md"><a.icon className="size-4" />{a.label}</CommandItem>)}
        </CommandGroup>
        <CommandGroup heading="Pages">
          {pages.map((p) => <CommandItem key={p.href} value={"page " + p.label} onSelect={() => go(p.href)} className="h-9 rounded-md"><p.icon className="size-4" />{p.label}</CommandItem>)}
        </CommandGroup>
        <CommandGroup heading="Creators">
          {(creators.data?.results || []).map((c) => (
            <CommandItem key={c.username} value={`creator ${c.username} ${c.name}`} onSelect={() => go(`/creator/?u=${encodeURIComponent(c.username)}`)} className="h-10 rounded-md">
              <Avatar src={img(c.picture)} name={c.name || c.username} size={22} />
              <span className="truncate">{c.name || c.username}</span><span className="truncate text-muted-foreground">@{c.username}</span>
              <span className="ml-auto text-micro text-muted-foreground tnum">{compact(c.followers)}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        {!!lists.data?.length && <CommandGroup heading="Shortlists">
          {lists.data.map((l) => <CommandItem key={l.id} value={"list " + l.name + " " + l.client} onSelect={() => go(`/lists/?id=${l.id}`)} className="h-9 rounded-md"><ListChecks className="size-4" />{l.name}<span className="text-muted-foreground">{l.client}</span></CommandItem>)}
        </CommandGroup>}
        {!!camps.data?.length && <CommandGroup heading="Campaigns">
          {camps.data.map((c) => <CommandItem key={c.id} value={"campaign " + c.name + " " + c.client} onSelect={() => go(`/campaigns/?id=${c.id}`)} className="h-9 rounded-md"><Flag className="size-4" />{c.name}<span className="text-muted-foreground">{c.client}</span></CommandItem>)}
        </CommandGroup>}
      </CommandList>
      </Command>
    </CommandDialog>
  );
}
