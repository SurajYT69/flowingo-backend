"use client";
/* "Like the ones you saved": accounts that your creators name in their captions. A few stand under the results, all of them in a panel where you can take several at once.
   Instagram removes the @ from captions, so the names are guessed: some are brands or friends. The panel says so. */
import Link from "next/link";
import { Fragment, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { plural } from "@/components/app/creators/campaign-words";
import { useGetPerson, useLeft } from "@/components/app/creators/find-new";
import { nameOf, pageOf } from "@/components/app/creators/person-words";
import { Checkbox } from "@/components/ui/checkbox";
import { btn, Empty, ErrorNote } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { useAllCreators, useLookup, useSuggestions } from "@/lib/queries";
import type { Suggestion } from "@/lib/types";
import { cn } from "@/lib/utils";

const SHOWN = 3;

function useAlike() {
  const q = useSuggestions(), mine = useAllCreators().data?.results || [];
  const rows = (q.data || []).filter((s) => !mine.some((r) => r.username === s.handle));
  return { q, rows, called: (u: string) => nameOf(mine.find((r) => r.username === u) || { username: u }) };
}

/** "Tara Menon and Kabir Rao named them in 6 posts, 2 paid". Each name opens that creator. `most`: a card under the results has no room for ten of them. */
function Why({ s, called, most = 99 }: { s: Suggestion; called: (u: string) => string; most?: number }) {
  const by = s.tagged_by.length > most ? s.tagged_by.slice(0, most - 1) : s.tagged_by, more = s.tagged_by.length - by.length;
  return (
    <p className="text-ui leading-7 text-muted-foreground">
      {by.map((u, i) => <Fragment key={u}>{i > 0 && (i === by.length - 1 && !more ? " and " : ", ")}<Link href={pageOf(u)} className="hit rounded-sm underline decoration-line-strong underline-offset-4 outline-none hover:text-ink hover:decoration-ink focus-visible:ring-2 focus-visible:ring-ring">{called(u)}</Link></Fragment>)}
      {more > 0 && ` and ${more} others`} named them in {plural(s.posts, "post")}{s.sponsored > 0 && `, ${s.sponsored} paid`}
    </p>
  );
}

/** Under the results. Quiet: it only stands there when there is somebody to show. */
export function Alike({ onAll, canEdit }: { onAll: () => void; canEdit: boolean }) {
  const { rows, called } = useAlike();
  if (!rows.length) return null;
  return (
    <section aria-labelledby="alike" className="mt-8">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="alike" className="text-title font-semibold tracking-[-0.015em] text-ink">Like the ones you saved</h2>
        <button type="button" onClick={onAll} className="hit shrink-0 rounded-sm text-ui font-medium text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">See all{rows.length > SHOWN && ` ${rows.length}`}</button>
      </div>
      <ul className="card-surface divide-y divide-line rounded-2xl px-4 xl:grid xl:grid-cols-3 xl:divide-x xl:divide-y-0 xl:px-0">
        {rows.slice(0, SHOWN).map((s) => <One key={s.handle} s={s} called={called} canEdit={canEdit} />)}
      </ul>
    </section>
  );
}

function One({ s, called, canEdit }: { s: Suggestion; called: (u: string) => string; canEdit: boolean }) {
  const { get, busy, problem, none } = useGetPerson();
  return (
    <li className="flex items-center gap-3 py-3.5 xl:p-4">
      <div className="min-w-0 flex-1"><InstagramName h={s.handle} />{problem ? <p role="alert" className="text-ui text-bad">{problem}</p> : <Why s={s} called={called} most={3} />}</div>
      {canEdit && !problem && <button type="button" className={btn.secondary} disabled={busy || none} aria-label={`Get numbers of @${s.handle}`} onClick={() => get(s.handle)}>{busy ? "Asking" : "Get numbers"}</button>}
    </li>
  );
}

const InstagramName = ({ h }: { h: string }) => <a href={`https://instagram.com/${h}`} target="_blank" rel="noreferrer" className="hit z-[1] inline-flex max-w-full items-center gap-1 rounded-sm text-lead font-medium text-ink underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"><span className="truncate">@{h}</span><ArrowUpRight className="size-4 shrink-0 text-muted-foreground" aria-label="opens Instagram" /></a>;

export function AlikeSheet({ open, onClose, canEdit }: { open: boolean; onClose: () => void; canEdit: boolean }) {
  const { q, rows, called } = useAlike(), { left, words } = useLeft(), look = useLookup();
  const [sel, setSel] = useState<Set<string>>(new Set()), [got, setGot] = useState<string[]>([]);
  const picked = rows.filter((r) => sel.has(r.handle)).map((r) => r.handle), many = left !== null && picked.length > left;
  const run = () => look.mutate({ handles: picked }, {
    onSuccess: (r) => { const ok = r.filter((x) => x.ok).map((x) => x.handle); setSel(new Set()); setGot(ok); toast(ok.length === r.length ? `${plural(ok.length, "creator")} added` : `${ok.length} of ${r.length} added. The others are personal, private or not on Instagram`); },
  });
  return (
    <Sheet open={open} onClose={onClose} title="Like the ones you saved" sub="Accounts that your creators name in their captions"
      footer={canEdit && rows.length > 0 && <div className="w-full">
        <button type="button" className={cn(btn.primary, "w-full")} disabled={!picked.length || many || look.isPending} onClick={run}>{look.isPending ? "Asking Instagram" : picked.length ? `Get numbers for ${plural(picked.length, "person", "people")}` : "Tick the ones you want"}</button>
        {words && <p className={cn("mt-2 text-center text-ui", many ? "text-warn" : "text-muted-foreground")}>{picked.length > 0 && `Uses ${plural(picked.length, "new creator")}. `}{words}</p>}
      </div>}>
      {q.isError && !q.data ? <ErrorNote bare what="these names" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} />
        : !q.data ? <div role="status" aria-label="Loading" className="space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="h-16 rounded-xl bg-soft" />)}</div>
        : !rows.length ? <Empty bare title="Nobody new yet">When the creators you know name other accounts in their captions, they show up here</Empty> : (
        <>
          {got.length > 0 && <p role="status" className="mb-3 rounded-xl bg-good/10 px-4 py-3 text-body text-ink">Added: {got.map((h, i) => <span key={h}>{i > 0 && ", "}<Link href={pageOf(h)} className="font-medium underline underline-offset-4">@{h}</Link></span>)}</p>}
          <ul className="divide-y divide-line">
            {rows.map((s) => (
              <li key={s.handle} className="flex min-h-17 items-center gap-3.5 py-2.5">
                {canEdit && <Checkbox className="after:-inset-3" aria-label={`Choose @${s.handle}`} checked={sel.has(s.handle)} onCheckedChange={(c) => setSel((p) => { const n = new Set(p); if (c) n.add(s.handle); else n.delete(s.handle); return n; })} />}
                <div className="min-w-0 flex-1"><InstagramName h={s.handle} /><Why s={s} called={called} /></div>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-ui text-muted-foreground">Names are read from captions. Some are brands, friends or private accounts, so look before you take them</p>
        </>
      )}
    </Sheet>
  );
}
