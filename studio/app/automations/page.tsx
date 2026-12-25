"use client";
/* Messages: Inbox | Auto-replies | Comments (?tab=). It opens on the people waiting for an answer.
   Every address that worked before still works: ?tab=rules|inbox|comments, ?tab=setup (the chat menu), ?new=1 (the guide), ?chat=<person>, ?rule=<auto-reply>, ?fix=access, ?filter=, ?ig=<account>.
   ?status=1 opens the sending status. */
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Activity, Ellipsis, MessageCircle, Plus, ShieldCheck } from "lucide-react";
import { CommentShield } from "@/components/app/comment-shield";
import { NotConnected } from "@/components/app/connect";
import { ChatMenuSheet } from "@/components/app/dm-menu";
import { InboxTab, isFilter, WAITING } from "@/components/app/inbox";
import { MessageAccessSheet } from "@/components/app/message-access";
import { SOFT_WARN } from "@/components/app/messages/hooks";
import { AutoReplies } from "@/components/app/messages/auto-replies";
import { SendingStatus } from "@/components/app/messages/sending-status";
import { RuleEditor } from "@/components/app/rule-editor";
import { RuleWizard } from "@/components/app/rule-wizard";
import { MobileTool } from "@/components/shell/mobile-bar";
import { Fab } from "@/components/ui/bottom-actions";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn } from "@/components/ui/kit";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { demoRules } from "@/lib/demo";
import { sampleChats, sampleFlags, useChats, useFlags } from "@/lib/inbox";
import { setAccount, useAccount, useCanEdit, useDemo, useRules, type Rule } from "@/lib/v2";
import { cn } from "@/lib/utils";

type Tab = "inbox" | "rules" | "comments";
type Params = Record<string, string | number | null>;

export default function Messages() {
  return <Suspense fallback={null}><Shell /></Suspense>;
}

/** Changes the address without loading anything, so a tab or a chat opens at once and the back button closes it. */
function address(change: Params, how: "stay" | "step" | "back" = "stay") {
  const p = new URLSearchParams(location.search);
  for (const [k, v] of Object.entries(change)) if (v == null) p.delete(k); else p.set(k, String(v));
  const s = p.toString(), url = "/automations/" + (s ? "?" + s : "");
  if (url === location.pathname + location.search) return;
  // Next follows the address only when the state is not its own object. `fg` = we added this step, so closing takes it away again.
  const ours = !!history.state?.fg;
  if (how === "step") history.pushState({ fg: true }, "", url); else if (how === "back" && ours) history.back(); else history.replaceState({ fg: ours }, "", url);
}

function Shell() {
  const p = useSearchParams(), want = p.get("tab");
  const demo = useDemo(), canEdit = useCanEdit(), { account, accounts } = useAccount(), ig = account?.ig_user_id;
  const isNew = p.get("new") === "1", rule = Number(p.get("rule")) || null, chat = p.get("chat"), fix = p.get("fix") === "access", status = p.get("status") === "1", other = p.get("ig"), wanted = p.get("filter");
  const tab: Tab = want === "comments" ? "comments" : want === "rules" || want === "setup" || (!want && !chat && (isNew || rule || fix || status)) ? "rules" : "inbox";
  const [edit, setEdit] = useState<Rule | null>(null);

  // A to-do can belong to another account (?ig=). Switch once, then forget it, so the customer can switch away again.
  // When they do switch, the open chat or auto-reply belongs to the old account, so it closes.
  const seen = useRef(ig);
  useEffect(() => {
    if (other && accounts.some((a) => a.ig_user_id === other)) { seen.current = other; setAccount(other); address({ ig: null }); }
    else if (ig && seen.current !== ig) { if (seen.current) address({ chat: null, rule: null }); seen.current = ig; }
  }, [other, accounts, ig]);

  const waiting = useChats(ig, "unanswered", "", WAITING, !demo), flags = useFlags(ig, "suggested", !demo), rules = useRules();
  const nWait = demo ? sampleChats("all", "").counts.unanswered : waiting.data?.counts.unanswered, nCheck = demo ? sampleFlags().length : flags.data?.counts.suggested;
  const mayAdd = canEdit && !demo && !!account;
  const mine = demo ? demoRules : rules.data?.filter((r) => r.ig_user_id === ig), one = tab === "rules" && !!mine?.some((r) => r.id === rule); // one auto-reply is open, so on phones it has the page to itself

  const go = (t: Tab) => address({ tab: t, new: null, rule: null, chat: null, fix: null, status: null, filter: null });
  const openGuide = useCallback(() => { if (mayAdd) address({ tab: "rules", new: 1, rule: null, chat: null, fix: null, status: null, filter: null }, "step"); }, [mayAdd]);
  // N, and "New auto-reply" from the search, work on every tab.
  useEffect(() => { window.addEventListener("fg:new", openGuide); return () => window.removeEventListener("fg:new", openGuide); }, [openGuide]);
  const step = () => (matchMedia("(min-width: 1024px)").matches ? "stay" : "step"); // laptops show both sides, nothing to go back from
  const showFix = () => address({ fix: "access", status: null }, status ? "stay" : "step"), showStatus = () => address({ status: 1 }, "step");

  if (!demo && !account) {
    return <><PageHeader title="Messages" /><NotConnected title="Connect Instagram to see your messages" icon={MessageCircle}>Answer people from here, and let Flowingo send your link when somebody comments a word</NotConnected></>;
  }

  const count = (n?: number) => (n ? <span className={cn("min-w-6 rounded-full px-1.5 text-center text-micro font-medium leading-5 text-warn tnum", SOFT_WARN)}>{n > 99 ? "99+" : n}</span> : null);
  const more = (cls: string) => (
    <DropdownMenu>
      <DropdownMenuTrigger className={cls} aria-label="More"><Ellipsis /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuItem onClick={showStatus}><Activity />Sending status</DropdownMenuItem>
        {!demo && <DropdownMenuItem onClick={showFix}><ShieldCheck />Message access</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
  return (
    <>
      <div className={cn(one && "max-md:hidden")}>
        <PageHeader title="Messages" className="mb-0! md:mb-2! md:min-h-12">
          {tab === "rules" && <span className={cn("flex items-center gap-2 max-md:hidden", one && "max-lg:hidden")}>{more(cn(btn.secondary, "w-12 px-0 md:h-12"))}{canEdit && <button type="button" className={btn.primary} disabled={!mayAdd} onClick={openGuide}><Plus />New auto-reply</button>}</span>}
        </PageHeader>
        <Tabs<Tab> value={tab} onChange={go} className="mb-3.5 md:mb-4" items={[{ value: "inbox", label: <>Inbox{count(nWait)}</> }, { value: "rules", label: "Auto-replies" }, { value: "comments", label: <>Comments{count(nCheck)}</> }]} />
      </div>
      {tab === "rules" && !one && <MobileTool>{more(cn(btn.icon, "text-ink"))}</MobileTool>}

      {tab === "inbox" ? <InboxTab key={"inbox" + (demo ? "" : ig) + (wanted || "")} open={chat} start={isFilter(wanted) ? wanted : "unanswered"} onNew={mayAdd ? openGuide : undefined} onFix={showFix}
          onOpen={(id) => (id ? address({ tab: "inbox", chat: id }, step()) : address({ chat: null }, "back"))} />
        : tab === "comments" ? <CommentShield key={"comments" + ig} />
        : <AutoReplies key={"rules" + (demo ? "" : ig)} picked={rule} onPick={(id) => (id ? address({ tab: "rules", rule: id }, step()) : address({ rule: null }, "back"))} onNew={mayAdd ? openGuide : undefined} onFix={showFix} onMenu={() => address({ tab: "setup" }, "step")} onStatus={showStatus} />}
      {tab === "rules" && !one && mayAdd && !!mine?.length && <Fab icon={Plus} onClick={openGuide}>New auto-reply</Fab>}

      <ChatMenuSheet open={want === "setup"} onClose={() => address({ tab: "rules" }, "back")} />
      <SendingStatus open={status} onClose={() => address({ status: null }, "back")} onFix={showFix} />
      <MessageAccessSheet open={fix} onClose={() => address({ fix: null }, "back")} ig={ig} />
      {isNew && mayAdd && <RuleWizard key={"guide" + ig} ig={ig} onClose={(made) => { if (made) address({ new: null, rule: made }); else address({ new: null }, "back"); }} onMore={setEdit} />}
      {edit && <RuleEditor key={edit.id} rule={edit} onClose={() => setEdit(null)} />}
    </>
  );
}
