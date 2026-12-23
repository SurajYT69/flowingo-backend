"use client";
import Link from "next/link";
import { useState } from "react";
import { motion } from "motion/react";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Empty, ErrorNote, btn } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { useAllCreators, useLookup, useSuggestions } from "@/lib/queries";
import { cn } from "@/lib/utils";

const GRID = "grid grid-cols-[28px_minmax(0,1fr)_56px] md:grid-cols-[28px_minmax(160px,1fr)_minmax(0,2fr)_72px_88px] items-center gap-x-4";

export default function Suggestions() {
  const s = useSuggestions();
  const saved = new Set((useAllCreators().data?.results || []).map((r) => r.username));
  const [sel, setSel] = useState<Set<string>>(new Set());
  const f = useLookup();
  const fetchSel = () => {
    const hs = [...sel];
    if (!hs.length) return toast("Tick the accounts to fetch first");
    toast(`Fetching ${hs.length}…`);
    f.mutate({ handles: hs }, { onSuccess: (r) => { setSel(new Set()); toast(`${r.filter((x) => x.ok).length} of ${hs.length} added. Others are personal, private or not found`); } });
  };
  return (
    <>
      <PageHeader title="Suggestions" sub="Accounts your saved creators credit in their captions. Fetch them to see who is a creator and who is a brand. Each one uses a lookup">
        <Link href="/discover/" className={btn.secondary}>Back to Discover</Link>
        <button type="button" className={btn.primary} onClick={fetchSel} disabled={f.isPending}><Plus aria-hidden />{f.isPending ? "Fetching…" : sel.size ? `Fetch ${sel.size}` : "Fetch selected"}</button>
      </PageHeader>
      {s.isError ? <ErrorNote error={s.error} /> : !s.data ? <Skeleton className="h-[480px] rounded-xl" /> : !s.data.length ? (
        <Empty title="No suggestions yet">Add more creators, and the accounts they tag show up here</Empty>
      ) : (
        <div className="card-surface overflow-hidden">
          <div className={cn(GRID, "h-10 border-b border-line px-4 text-caption text-muted-foreground")}>
            <span /><span>Account</span><span className="hidden md:block">Tagged by</span><span className="text-right">Posts</span><span className="hidden text-right md:block">Sponsored</span>
          </div>
          <ul>
            {s.data.filter((x) => !saved.has(x.handle)).map((x, i) => (
              <motion.li key={x.handle} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 20) * 0.012 }}
                className={cn(GRID, "h-12 border-b border-line px-4 text-ui last:border-0", sel.has(x.handle) ? "bg-brand-soft/50" : "hover:bg-soft/60")}>
                <Checkbox aria-label={`Select @${x.handle}`} checked={sel.has(x.handle)} onCheckedChange={(c) => setSel((p) => { const n = new Set(p); if (c) n.add(x.handle); else n.delete(x.handle); return n; })} />
                <a href={`https://instagram.com/${x.handle}`} target="_blank" rel="noreferrer" className="truncate font-medium text-ink hover:underline">@{x.handle}</a>
                <span className="hidden truncate text-muted-foreground md:block">
                  {x.tagged_by.map((u, j) => <span key={u}>{j > 0 && ", "}<Link href={`/creator/?u=${encodeURIComponent(u)}`} className="hover:text-ink hover:underline">@{u}</Link></span>)}
                </span>
                <span className="text-right text-ink tnum">{x.posts}</span>
                <span className="hidden text-right text-ink tnum md:block">{x.sponsored || "–"}</span>
              </motion.li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-3 text-ui text-muted-foreground">Detected from caption credits, because Instagram&apos;s API removes the @ from captions. Some may be brands, friends or private.</p>
    </>
  );
}
