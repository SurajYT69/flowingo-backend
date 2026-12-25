"use client";
/* What people see before they type anything: up to 4 starter questions and up to 5 lines in the chat menu. Both are saved on Instagram itself. */
import { useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { sendsWords, tellApart, whenWords, whereWords } from "@/components/app/messages/words";
import { fullUrl, isUrl } from "@/components/app/messages/url";
import { btn, ErrorNote, field } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { demoRules } from "@/lib/demo";
import { SAMPLE_MENU, useInstagramMenu, useSaveMenu, type InstagramMenu, type MenuItem, type Starter } from "@/lib/inbox";
import { useAccount, useCanEdit, useDemo, useRules, type Rule } from "@/lib/v2";
import { cn } from "@/lib/utils";

export function ChatMenuSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dirty = useRef(false);
  const close = async () => { if (!dirty.current || await confirmAsk({ title: "Close without saving?", body: "What you changed here is not on Instagram yet", confirm: "Close" })) { dirty.current = false; onClose(); } };
  return (
    <Sheet open={open} onClose={close} wide title="Chat menu and starter questions" sub="What people see when they open a chat">
      {open && <Loader dirty={(v) => { dirty.current = v; }} />}
    </Sheet>
  );
}

function Loader({ dirty }: { dirty: (v: boolean) => void }) {
  const demo = useDemo(), { account } = useAccount(), ig = account?.ig_user_id;
  const live = useInstagramMenu(ig, !demo), rules = useRules();
  const mine = demo ? demoRules : (rules.data || []).filter((r) => r.ig_user_id === ig);
  const data = demo ? SAMPLE_MENU : live.data;
  if (!data) return live.error ? <ErrorNote bare what="your chat menu" error={live.error} retrying={live.isFetching} onRetry={() => live.refetch()} /> : <div role="status" aria-label="Loading" className="space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 rounded-2xl bg-soft" />)}</div>;
  // Starts again when Instagram's copy changes, so the form always begins with what is live.
  return <Form key={(ig || "") + JSON.stringify(data)} data={data} rules={mine} ig={ig} dirty={dirty} />;
}

/** What a tap does: open a link, start an auto-reply, or land in the inbox. */
function Answer({ label, value, url, rules, onChange, disabled }: { label: string; value: number | null; url?: string | null; rules: Rule[]; onChange: (v: { rule_id: number | null; url: string | null }) => void; disabled?: boolean }) {
  const known = value == null || rules.some((r) => r.id === value);
  // What it sends matters here, not the word that starts it.
  const name = (r: Rule) => `${tellApart(r, rules, [sendsWords, whenWords, whereWords])}${r.enabled ? "" : ", is off"}`;
  return (
    <select aria-label={label} className={cn(field, "pr-2")} disabled={disabled} value={url != null ? "link" : value == null ? "inbox" : String(value)}
      onChange={(e) => onChange(e.target.value === "link" ? { rule_id: null, url: "" } : { url: null, rule_id: e.target.value === "inbox" ? null : Number(e.target.value) })}>
      <option value="inbox">Goes to your inbox, you answer</option>
      {url !== undefined && <option value="link">Opens a link</option>}
      {!known && <option value={String(value)}>An auto-reply you deleted</option>}
      {rules.length > 0 && <optgroup label="Starts an auto-reply">{rules.map((r) => <option key={r.id} value={r.id}>{name(r)}</option>)}</optgroup>}
    </select>
  );
}

function Form({ data, rules, ig, dirty }: { data: InstagramMenu; rules: Rule[]; ig?: string; dirty: (v: boolean) => void }) {
  const demo = useDemo(), off = !useCanEdit() || demo, save = useSaveMenu(ig);
  const [ice, setIce] = useState<Starter[]>(data.ice_breakers), [menu, setMenu] = useState<MenuItem[]>(data.menu);
  const put = <T,>(xs: T[], i: number, p: Partial<T>) => xs.map((x, j) => (j === i ? { ...x, ...p } : x));
  const change = (n: { ice?: Starter[]; menu?: MenuItem[] }) => { if (n.ice) setIce(n.ice); if (n.menu) setMenu(n.menu); dirty(JSON.stringify([n.ice || ice, n.menu || menu]) !== JSON.stringify([data.ice_breakers, data.menu])); };
  const gone = (id: number | null) => id != null && !rules.some((r) => r.id === id);
  const iceNew = JSON.stringify(ice) !== JSON.stringify(data.ice_breakers), menuNew = JSON.stringify(menu) !== JSON.stringify(data.menu);
  const problem = [...ice, ...menu].some((x) => !("question" in x ? x.question : x.title).trim()) ? "Fill in every line, or remove it"
    : [...ice, ...menu].some((x) => gone(x.rule_id)) ? "One line starts an auto-reply you deleted. Pick something else"
    : menu.some((x) => x.url != null && !isUrl(x.url)) ? "Check the link" : null;
  const send = () => save.mutate({ ...(iceNew ? { ice_breakers: ice } : {}), ...(menuNew ? { menu: menu.map((x) => ({ ...x, url: x.url == null ? null : fullUrl(x.url) })) } : {}) }, { onSuccess: () => dirty(false) });
  const line = "space-y-2.5 rounded-2xl border border-line-strong p-3";
  const bin = (label: string, onClick: () => void) => !off && <button type="button" className={cn(btn.icon, "size-13 md:size-12")} aria-label={label} onClick={onClick}><Trash2 /></button>;
  const head = (title: string, sub: string, n: number, max: number) => (
    <div className="mb-3"><div className="flex items-baseline justify-between gap-3"><h3 className="text-title font-semibold tracking-[-0.015em] text-ink">{title}</h3><span className="text-ui text-muted-foreground tnum">{n} of {max}</span></div><p className="mt-0.5 text-ui text-muted-foreground">{sub}</p></div>
  );
  return (
    <div className="space-y-8">
      <section>
        {head("Starter questions", "Instagram shows them to someone who opens a new chat. One tap sends the question", ice.length, 4)}
        <ul className="space-y-2.5">
          {ice.map((x, i) => (
            <li key={i} className={line}>
              <div className="flex gap-1.5"><input className={field} disabled={off} maxLength={80} value={x.question} onChange={(e) => change({ ice: put(ice, i, { question: e.target.value }) })} placeholder="What are your prices?" aria-label={`Question ${i + 1}`} />{bin(`Remove question ${i + 1}`, () => change({ ice: ice.filter((_, j) => j !== i) }))}</div>
              <Answer label={`What happens after question ${i + 1}`} value={x.rule_id} rules={rules} disabled={off} onChange={(v) => change({ ice: put(ice, i, { rule_id: v.rule_id }) })} />
            </li>
          ))}
        </ul>
        {!off && ice.length < 4 && <button type="button" className={cn(btn.secondary, "mt-2.5")} onClick={() => change({ ice: [...ice, { question: "", rule_id: null }] })}><Plus />Add a question</button>}
      </section>
      <section>
        {head("Chat menu", "Always there behind the menu sign in the chat, on phones only", menu.length, 5)}
        <ul className="space-y-2.5">
          {menu.map((x, i) => (
            <li key={i} className={line}>
              <div className="flex gap-1.5"><input className={field} disabled={off} maxLength={30} value={x.title} onChange={(e) => change({ menu: put(menu, i, { title: e.target.value }) })} placeholder="Order online" aria-label={`Menu line ${i + 1}`} />{bin(`Remove menu line ${i + 1}`, () => change({ menu: menu.filter((_, j) => j !== i) }))}</div>
              <Answer label={`What menu line ${i + 1} does`} value={x.rule_id} url={x.url} rules={rules} disabled={off} onChange={(v) => change({ menu: put(menu, i, v) })} />
              {x.url != null && <input className={field} disabled={off} inputMode="url" autoCapitalize="none" value={x.url} onChange={(e) => change({ menu: put(menu, i, { url: e.target.value }) })} placeholder="yoursite.com/order" aria-label={`Link of menu line ${i + 1}`} />}
            </li>
          ))}
        </ul>
        {!off && menu.length < 5 && <button type="button" className={cn(btn.secondary, "mt-2.5")} onClick={() => change({ menu: [...menu, { title: "", url: "", rule_id: null }] })}><Plus />Add a line</button>}
      </section>
      {(iceNew || menuNew) && (
        <div className="sticky -bottom-5 -mx-4 -mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-card px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 md:-mx-6 md:px-6 md:pb-4">
          {problem && <p role="status" className="min-w-0 flex-1 basis-52 text-ui text-ink-2">{problem}</p>}
          <button type="button" className={cn(btn.primary, "flex-1")} disabled={!!problem || save.isPending} onClick={send}>{save.isPending ? "Saving" : "Save on Instagram"}</button>
        </div>
      )}
    </div>
  );
}
