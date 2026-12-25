"use client";
/* What to do with the people you ticked. Stands at the bottom of the results and stays in sight while the list is longer than the screen. */
import { AnimatePresence, motion } from "motion/react";
import { Bookmark, Download, X } from "lucide-react";
import { toCsv, download } from "@/lib/csv";
import type { CreatorRow } from "@/lib/types";
import { cn } from "@/lib/utils";

const act = "inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3.5 font-medium outline-none transition-colors hover:bg-white/12 focus-visible:ring-2 focus-visible:ring-white/70 [&_svg]:size-4.5";

export function SelectionBar({ rows, canEdit, onSave, onCampaign, onClear }: { rows: CreatorRow[]; canEdit: boolean; onSave: () => void; onCampaign: () => void; onClear: () => void }) {
  return (
    <AnimatePresence>
      {rows.length > 0 && (
        <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 12, opacity: 0 }} role="toolbar" aria-label="People you chose"
          className="sticky bottom-[calc(88px+env(safe-area-inset-bottom))] z-30 mx-auto mt-4 flex w-full flex-wrap items-center gap-1.5 rounded-2xl bg-ink p-1.5 text-body text-white shadow-lg sm:w-max md:bottom-6">
          <span className="flex-1 px-2.5 tnum sm:pr-4" aria-live="polite">{rows.length} chosen</span>
          {/* Phones: the two buttons that matter get a line of their own. */}
          {canEdit && <><button type="button" className={cn(act, "bg-white/12 max-sm:order-3 max-sm:flex-1")} onClick={onSave}><Bookmark aria-hidden />Save</button>
            <button type="button" className={cn(act, "bg-white/12 max-sm:order-3 max-sm:flex-[2]")} onClick={onCampaign}>Add to campaign</button></>}
          <button type="button" className={cn(act, "max-sm:w-11 max-sm:px-0")} aria-label="Download as a spreadsheet" onClick={() => download("creators.csv", toCsv(rows))}><Download aria-hidden /><span className="max-sm:hidden">Spreadsheet</span></button>
          <button type="button" className={cn(act, "w-11 px-0 text-white/80")} aria-label="Choose nobody" onClick={onClear}><X aria-hidden /></button>
          {canEdit && <span className="order-2 h-0 basis-full sm:hidden" aria-hidden />}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
