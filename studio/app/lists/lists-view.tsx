"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { FileText, Plus, Sheet, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { StatGrid } from "@/components/ui/stat";
import { CreatorRows } from "@/components/discover/creator-rows";
import { Empty, btn, field } from "@/components/ui/kit";
import { ConfirmDialog } from "@/components/app/dialogs";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { api, csvUrl } from "@/lib/api";
import { qk, useLists } from "@/lib/queries";
import { compact, inr, lakh } from "@/lib/format";
import { cn } from "@/lib/utils";

export function ListsView() {
  const id = Number(useSearchParams().get("id")) || null;
  const router = useRouter();
  const qc = useQueryClient();
  const lists = useLists();
  const [name, setName] = useState(""), [client, setClient] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onNew = () => nameRef.current?.focus();
    window.addEventListener("fg:new", onNew);
    return () => window.removeEventListener("fg:new", onNew);
  }, []);
  const create = useMutation({
    mutationFn: () => api.createList(name.trim(), client.trim()),
    onSuccess: (r) => { setName(""); setClient(""); qc.invalidateQueries({ queryKey: qk.lists }); router.push(`/lists/?id=${r.id}`); },
    onError: (e) => toast(e.message),
  });
  const cur = lists.data?.find((l) => l.id === id);

  return (
    <>
      <PageHeader title="Shortlists" sub="Group creators for a client, then export them or send a client report" />
      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div className="space-y-4">
          <form className="card-surface space-y-2 p-4" onSubmit={(e) => { e.preventDefault(); if (name.trim()) create.mutate(); }}>
            <input ref={nameRef} className={cn(field, "h-9")} value={name} onChange={(e) => setName(e.target.value)} placeholder="List name, like Diwali skincare" aria-label="List name" required />
            <input className={cn(field, "h-9")} value={client} onChange={(e) => setClient(e.target.value)} placeholder="Client (optional)" aria-label="Client" />
            <button className={cn(btn.primary, "w-full")} disabled={create.isPending}><Plus aria-hidden />New list</button>
          </form>
          <nav aria-label="Shortlists">
            {!lists.data ? <Skeleton className="h-24 rounded-xl" /> : lists.data.length ? (
              <ul className="space-y-0.5">
                {lists.data.map((l) => (
                  <li key={l.id}>
                    <Link href={`/lists/?id=${l.id}`} aria-current={l.id === id ? "page" : undefined}
                      className={cn("relative flex items-center gap-3 rounded-md px-3 py-2 transition-colors", l.id === id ? "text-ink" : "text-ink-2 hover:bg-soft")}>
                      {l.id === id && <motion.span layoutId="list-pill" className="absolute inset-0 rounded-md bg-white shadow-[0_1px_2px_rgb(0_0_0/.05),0_0_0_1px_var(--line)]" transition={{ type: "spring", stiffness: 380, damping: 34 }} />}
                      <span className="relative min-w-0 flex-1"><span className="block truncate text-body font-medium">{l.name}</span><span className="block truncate text-caption text-muted-foreground">{l.client || "No client"}</span></span>
                      <span className="relative text-caption text-muted-foreground tnum">{l.count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="px-3 text-ui text-muted-foreground">No shortlists yet</p>}
          </nav>
        </div>
        {cur ? <ListDetail id={cur.id} name={cur.name} client={cur.client} /> : (
          <Empty title="Pick or create a shortlist">Select creators in Discover and add them to a list from the bar at the bottom.</Empty>
        )}
      </div>
    </>
  );
}

function ListDetail({ id, name, client }: { id: number; name: string; client: string }) {
  const qc = useQueryClient();
  const router = useRouter();
  const [del, setDel] = useState(false);
  const rows = useQuery({ queryKey: qk.creators({ list: id }), queryFn: () => api.creators({ list: id }) });
  const r = rows.data?.results || [];
  const remove = useMutation({
    mutationFn: (u: string) => api.setListItem(id, u, false),
    onSuccess: () => { qc.invalidateQueries({ queryKey: qk.creators({ list: id }) }); qc.invalidateQueries({ queryKey: qk.lists }); },
  });
  const drop = useMutation({ mutationFn: () => api.deleteList(id), onSuccess: () => { qc.invalidateQueries({ queryKey: qk.lists }); router.push("/lists/"); toast("List deleted"); } });
  const lo = r.reduce((s, x) => s + (x.cost?.low || 0), 0), hi = r.reduce((s, x) => s + (x.cost?.high || 0), 0);
  return (
    <motion.div key={id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="min-w-0">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-h3 font-medium tracking-[-0.02em] text-ink">{name}</h2><p className="text-ui text-muted-foreground">{client || "No client"} · {r.length} creators</p></div>
        <div className="flex flex-wrap gap-2">
          <a className={btn.secondary} href={csvUrl({ list: id, name })}><Sheet aria-hidden />CSV for Sheets</a>
          <a className={btn.primary} href={`/report/?list=${id}`} target="_blank" rel="noreferrer"><FileText aria-hidden />Client report</a>
          <button type="button" className={btn.icon} aria-label="Delete list" onClick={() => setDel(true)}><Trash2 /></button>
        </div>
      </div>
      <StatGrid cols={3} className="mb-6" items={[
        { label: "Budget", hero: true, value: r.length ? `${inr(lo)}–${lakh(hi)}` : null, note: r.length ? "One reel each, before agency fee" : "Add creators to price the list" },
        { label: "Combined followers", value: compact(r.reduce((s, x) => s + x.followers, 0)), note: "Before overlap" },
        { label: "Views per round", value: compact(r.reduce((s, x) => s + (x.views_median || 0), 0)), note: "One post each, median views" },
      ]} />
      <CreatorRows rows={r} loading={rows.isPending} onRemove={(u) => remove.mutate(u)}
        empty={<div className="px-6 py-14 text-center text-ui text-muted-foreground">No creators yet. Select some in <Link className="text-ink underline underline-offset-4" href="/discover/">Discover</Link>.</div>} />
      <ConfirmDialog open={del} onOpenChange={setDel} title={`Delete “${name}”?`} body="Creators stay saved; only the list goes." confirm="Delete list" onConfirm={() => drop.mutate()} />
    </motion.div>
  );
}
