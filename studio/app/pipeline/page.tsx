"use client";
import { confirmAsk } from "@/components/app/ask";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LayoutGroup, motion } from "motion/react";
import { Mail, MessageCircle, MoreHorizontal, X } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorNote, btn } from "@/components/ui/kit";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { api, img } from "@/lib/api";
import { qk, usePipeline } from "@/lib/queries";
import type { Pipeline, PipelineItem } from "@/lib/types";
import { cap, compact, costRange, pct } from "@/lib/format";
import { cn } from "@/lib/utils";

const msg = (u: string) => `Hi! I'm reaching out from our agency about a paid Instagram collaboration. We loved your recent posts, @${u}. Could you share your rates and availability?`;

export default function PipelinePage() {
  const p = usePipeline();
  const qc = useQueryClient();
  const [over, setOver] = useState<string | null>(null);
  const move = useMutation({
    mutationFn: ({ u, stage }: { u: string; stage: string }) => api.setStage(u, stage),
    onMutate: async ({ u, stage }) => {   // optimistic: the card moves at once
      await qc.cancelQueries({ queryKey: qk.pipeline });
      const prev = qc.getQueryData<Pipeline>(qk.pipeline);
      if (prev) qc.setQueryData<Pipeline>(qk.pipeline, { ...prev, items: prev.items.map((i) => (i.username === u ? { ...i, stage } : i)) });
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(qk.pipeline, ctx.prev),
    onSettled: () => { qc.invalidateQueries({ queryKey: qk.pipeline }); qc.invalidateQueries({ queryKey: ["creator"] }); },
  });
  const remove = useMutation({ mutationFn: (u: string) => api.removeFromPipeline(u), onSuccess: () => qc.invalidateQueries({ queryKey: qk.pipeline }) });

  return (
    <>
      <PageHeader title="Pipeline" sub="Track outreach from shortlist to payment. Drag a card to move it. Email and WhatsApp open with a ready message." />
      {p.isError ? <ErrorNote error={p.error} /> : !p.data ? <Skeleton className="h-[420px] rounded-xl" /> : (
        <LayoutGroup>
          <div className="mb-3 flex flex-wrap gap-1.5 text-[12.5px]">
            {p.data.stages.map((s) => { const n = p.data.items.filter((i) => i.stage === s).length; return (
              <button key={s} type="button" onClick={() => document.getElementById("stage-" + s)?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" })}
                className={cn("rounded-full border px-3 py-1", n ? "border-brand/30 bg-brand-soft text-brand-ink" : "border-line bg-white text-muted-foreground")}>{cap(s)} <b className="font-medium tnum">{n}</b></button>
            ); })}
          </div>
          <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-4 md:-mx-10 md:px-10">
            {p.data.stages.map((s) => {
              const cards = p.data.items.filter((i) => i.stage === s);
              return (
                <section key={s} id={"stage-" + s} aria-label={cap(s)}
                  onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver((o) => (o === s ? null : o))}
                  onDrop={(e) => { e.preventDefault(); setOver(null); const u = e.dataTransfer.getData("text/plain"); if (u) move.mutate({ u, stage: s }); }}
                  className={cn("flex w-[248px] shrink-0 flex-col rounded-xl bg-black/[.03] p-2 transition-colors duration-150", over === s && "bg-black/[.06] ring-1 ring-ink/15")}>
                  <h2 className="flex h-8 items-center justify-between px-2 text-[12.5px] font-medium text-ink-2">{cap(s)}<span className="font-mono text-[11px] text-muted-foreground tnum">{cards.length}</span></h2>
                  <ul className="flex min-h-16 flex-col gap-2">
                    {cards.map((i) => <Card key={i.username} i={i} stages={p.data.stages} onMove={(stage) => move.mutate({ u: i.username, stage })} onRemove={async () => { if (await confirmAsk({ title: `Remove @${i.username} from the pipeline?`, body: "Their stage and notes here are removed. They stay in Discover and your shortlists.", confirm: "Remove" })) remove.mutate(i.username); }} />)}
                    {!cards.length && <li className="grid h-16 place-items-center rounded-lg border border-dashed border-line-strong text-[12px] text-faint">Nobody here</li>}
                  </ul>
                </section>
              );
            })}
          </div>
        </LayoutGroup>
      )}
    </>
  );
}

function Card({ i, stages, onMove, onRemove }: { i: PipelineItem; stages: string[]; onMove: (s: string) => void; onRemove: () => void }) {
  const phone = (i.phone || "").replace(/\D/g, "").replace(/^(?!91)(\d{10})$/, "91$1");
  return (
    <motion.li layout layoutId={"pipe-" + i.username} transition={{ type: "spring", stiffness: 420, damping: 36 }}>
     <div draggable onDragStart={(e) => { e.dataTransfer.setData("text/plain", i.username); e.dataTransfer.effectAllowed = "move"; }}
      className="group cursor-grab rounded-lg bg-white p-3 shadow-[0_0_0_1px_var(--line),0_1px_2px_rgb(0_0_0/.04)] transition-shadow hover:shadow-[0_0_0_1px_var(--line-strong),0_4px_12px_-4px_rgb(0_0_0/.1)] active:cursor-grabbing">
      <Link href={`/creator/?u=${encodeURIComponent(i.username)}`} className="flex min-w-0 items-center gap-2.5" draggable={false}>
        <Avatar src={img(i.picture)} name={i.name || i.username} size={30} />
        <span className="min-w-0"><span className="block truncate text-[13px] font-medium text-ink">{i.name || i.username}</span><span className="block truncate text-[11.5px] text-muted-foreground">@{i.username}</span></span>
      </Link>
      <div className="mt-2.5 flex justify-between text-[12px] text-ink-2 tnum"><span>{compact(i.followers)}</span><span>{pct(i.er_median)}</span><span>{costRange(i.cost)}</span></div>
      <div className="mt-2 flex items-center gap-0.5 border-t border-line pt-2">
        {i.email && <a className={btn.icon} title="Email" aria-label={`Email @${i.username}`} href={`mailto:${i.email}?subject=${encodeURIComponent("Collaboration enquiry")}&body=${encodeURIComponent(msg(i.username))}`}><Mail /></a>}
        {phone && <a className={btn.icon} title="WhatsApp" aria-label={`WhatsApp @${i.username}`} target="_blank" rel="noreferrer" href={`https://wa.me/${phone}?text=${encodeURIComponent(msg(i.username))}`}><MessageCircle /></a>}
        <DropdownMenu>
          <DropdownMenuTrigger className={cn(btn.icon, "ml-auto")} aria-label={`Move @${i.username}`}><MoreHorizontal /></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44 rounded-xl p-1.5 shadow-lg">
            <DropdownMenuRadioGroup value={i.stage} onValueChange={(s) => onMove(String(s))}>
              {stages.map((s) => <DropdownMenuRadioItem key={s} value={s} className="h-8 rounded-md text-[13px]">{cap(s)}</DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <button type="button" className={btn.icon} aria-label={`Remove @${i.username} from the pipeline`} onClick={onRemove}><X /></button>
      </div>
     </div>
    </motion.li>
  );
}
