"use client";
import { AnimatePresence, motion } from "motion/react";
import { Columns3, Download, X } from "lucide-react";
import { AddToListMenu } from "@/components/app/add-to-list";
import { useAddToPipeline } from "@/lib/queries";
import { toCsv, download } from "@/lib/csv";
import type { CreatorRow } from "@/lib/types";

const act = "inline-flex h-8 items-center gap-1.5 rounded-full px-3 outline-none transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/60 active:scale-[.97] [&_svg]:size-3.5";

export function SelectionBar({ rows, onClear }: { rows: CreatorRow[]; onClear: () => void }) {
  const pipe = useAddToPipeline();
  const users = rows.map((r) => r.username);
  return (
    <AnimatePresence>
      {rows.length > 0 && (
        <motion.div initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 16, opacity: 0 }} transition={{ type: "spring", stiffness: 420, damping: 34 }}
          className="fixed inset-x-0 bottom-20 z-40 mx-auto flex w-max max-w-[calc(100vw-24px)] items-center gap-1 rounded-full bg-ink p-1.5 pl-4 text-ui text-white shadow-lg md:bottom-6 md:translate-x-[116px]" role="toolbar" aria-label="Selected creators">
          <span className="mr-2 tnum">{rows.length} selected</span>
          <AddToListMenu users={users} className={act} onDone={onClear} />
          <button type="button" className={act} onClick={() => pipe.mutate({ users }, { onSuccess: onClear })}><Columns3 aria-hidden />Pipeline</button>
          <button type="button" className={act} onClick={() => download("flowingo-selection.csv", toCsv(rows))}><Download aria-hidden />CSV</button>
          <button type="button" onClick={onClear} aria-label="Clear selection" className="ml-1 grid size-8 place-items-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white"><X className="size-4" /></button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
