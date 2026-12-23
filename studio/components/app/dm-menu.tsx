"use client";
/* Setup tab: what a person sees before they type anything. Conversation starters (up to 4) and the DM menu (up to 5), saved on Instagram itself. */
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useAccount, useDemo, useRules, type Rule } from "@/lib/v2";
import { SAMPLE_MENU, useInstagramMenu, useSaveMenu, type InstagramMenu, type MenuItem, type Starter } from "@/lib/inbox";
import { demoRules } from "@/lib/demo";
import { btn, Card, ErrorNote, field } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

export function DmMenu() {
  const demo = useDemo();
  const { account } = useAccount();
  const live = useInstagramMenu(account?.ig_user_id, !demo);
  const rules = useRules();
  const mine = demo ? demoRules : (rules.data || []).filter((r) => r.ig_user_id === account?.ig_user_id);
  const data = demo ? SAMPLE_MENU : live.data;
  if (!demo && live.error) return <ErrorNote error={live.error} />;
  if (!data) return <div className="grid gap-5 lg:grid-cols-2"><div className="h-64 rounded-2xl bg-soft" /><div className="h-64 rounded-2xl bg-soft" /></div>;
  // Remount when Instagram's copy changes, so the form always starts from what is live.
  return <Editor key={(account?.ig_user_id || "") + JSON.stringify(data)} data={data} rules={mine} demo={demo} ig={account?.ig_user_id} />;
}

function Answer({ value, url, rules, onChange, disabled }: { value: number | null; url?: string | null; rules: Rule[]; onChange: (v: { rule_id: number | null; url: string | null }) => void; disabled?: boolean }) {
  const known = value == null || rules.some((r) => r.id === value);
  return (
    <select aria-label="What happens" className={cn(field, "h-9 text-ui")} disabled={disabled} value={url != null ? "link" : value == null ? "inbox" : String(value)}
      onChange={(e) => onChange(e.target.value === "link" ? { rule_id: null, url: "" } : { url: null, rule_id: e.target.value === "inbox" ? null : Number(e.target.value) })}>
      <option value="inbox">Goes to the inbox, you answer</option>
      {url !== undefined && <option value="link">Opens a link</option>}
      {!known && <option value={String(value)}>A rule you deleted</option>}
      <optgroup label="Run a rule">{rules.map((r) => <option key={r.id} value={r.id}>{r.name}{r.enabled ? "" : " (off)"}</option>)}</optgroup>
    </select>
  );
}

function Editor({ data, rules, demo, ig }: { data: InstagramMenu; rules: Rule[]; demo: boolean; ig?: string }) {
  const [ice, setIce] = useState<Starter[]>(data.ice_breakers);
  const [menu, setMenu] = useState<MenuItem[]>(data.menu);
  const save = useSaveMenu(ig);
  const edit = <T,>(xs: T[], i: number, p: Partial<T>) => xs.map((x, j) => (j === i ? { ...x, ...p } : x));
  const iceChanged = JSON.stringify(ice) !== JSON.stringify(data.ice_breakers), menuChanged = JSON.stringify(menu) !== JSON.stringify(data.menu);
  const gone = (id: number | null) => id != null && !rules.some((r) => r.id === id);
  const iceBad = ice.some((x) => !x.question.trim() || gone(x.rule_id)), menuBad = menu.some((x) => !x.title.trim() || gone(x.rule_id) || (x.url != null && !/^https?:\/\/\S+$/.test(x.url)));
  const row = "space-y-2 rounded-xl border border-line p-3";
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
      <Card title="Conversation starters" aside={<span className="text-caption tnum">{ice.length} of 4</span>}>
        <p className="mb-4 text-ui text-muted-foreground">Questions Instagram shows someone who opens a new chat with you. One tap sends it.</p>
        <div className="space-y-2">
          {ice.map((x, i) => (
            <div key={i} className={row}>
              <div className="flex gap-2">
                <input className={cn(field, "h-9 text-ui")} disabled={demo} maxLength={80} value={x.question} onChange={(e) => setIce(edit(ice, i, { question: e.target.value }))} placeholder="What are your prices?" aria-label={`Question ${i + 1}`} />
                <button type="button" className={btn.icon} disabled={demo} aria-label={`Remove question ${i + 1}`} onClick={() => setIce(ice.filter((_, j) => j !== i))}><Trash2 /></button>
              </div>
              <Answer value={x.rule_id} rules={rules} disabled={demo} onChange={(v) => setIce(edit(ice, i, { rule_id: v.rule_id }))} />
            </div>
          ))}
        </div>
        <Foot add="Add a question" onAdd={() => setIce([...ice, { question: "", rule_id: null }])} full={ice.length >= 4} demo={demo} changed={iceChanged} bad={iceBad} saving={save.isPending} onSave={() => save.mutate({ ice_breakers: ice })} />
      </Card>
      <Card title="DM menu" aside={<span className="text-caption tnum">{menu.length} of 5</span>}>
        <p className="mb-4 text-ui text-muted-foreground">Always there in the chat, behind the menu icon. Phones only.</p>
        <div className="space-y-2">
          {menu.map((x, i) => (
            <div key={i} className={row}>
              <div className="flex gap-2">
                <input className={cn(field, "h-9 text-ui")} disabled={demo} maxLength={30} value={x.title} onChange={(e) => setMenu(edit(menu, i, { title: e.target.value }))} placeholder="Order online" aria-label={`Menu item ${i + 1}`} />
                <button type="button" className={btn.icon} disabled={demo} aria-label={`Remove menu item ${i + 1}`} onClick={() => setMenu(menu.filter((_, j) => j !== i))}><Trash2 /></button>
              </div>
              <Answer value={x.rule_id} url={x.url} rules={rules} disabled={demo} onChange={(v) => setMenu(edit(menu, i, v))} />
              {x.url != null && <input className={cn(field, "h-9 text-ui")} disabled={demo} type="url" value={x.url} onChange={(e) => setMenu(edit(menu, i, { url: e.target.value }))} placeholder="https://" aria-label={`Link for menu item ${i + 1}`} />}
            </div>
          ))}
        </div>
        <Foot add="Add an item" onAdd={() => setMenu([...menu, { title: "", url: "", rule_id: null }])} full={menu.length >= 5} demo={demo} changed={menuChanged} bad={menuBad} saving={save.isPending} onSave={() => save.mutate({ menu })} />
      </Card>
    </div>
  );
}

function Foot({ add, onAdd, full, demo, changed, bad, saving, onSave }: { add: string; onAdd: () => void; full: boolean; demo: boolean; changed: boolean; bad: boolean; saving: boolean; onSave: () => void }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {!full && <button type="button" className={cn(btn.ghost, btn.sm)} disabled={demo} onClick={onAdd}><Plus />{add}</button>}
      {changed && <span className="ml-auto flex items-center gap-3">{bad && <span className="text-caption text-muted-foreground">Fill in every row first</span>}<button type="button" className={cn(btn.primary, btn.sm)} disabled={bad || saving} onClick={onSave}>{saving ? "Saving" : "Save on Instagram"}</button></span>}
    </div>
  );
}
