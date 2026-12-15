import { compact, inr, type Creator } from "@/lib/format";

const AVATAR = ["bg-sun", "bg-mint", "bg-coral"] as const;

/** Creator result card (DESIGN.md §5). Always sample data on the landing page. */
export function CreatorCard({ c, tone = 0, className = "" }: { c: Creator; tone?: number; className?: string }) {
  return (
    <article
      className={`grid grid-cols-[52px_1fr] items-center gap-x-3.5 gap-y-2 rounded-[16px] bg-white px-4 py-3.5 shadow-[var(--shadow-card)] sm:grid-cols-[52px_1fr_auto] ${className}`}
    >
      <div aria-hidden className={`relative size-[52px] overflow-hidden rounded-[16px] ${AVATAR[tone % 3]}`}>
        <span className="absolute -right-2 -bottom-2 size-8 rounded-full bg-white/45" />
      </div>
      <div className="min-w-0">
        <p className="truncate font-bold">@{c.handle}</p>
        <p className="text-[13px] text-muted">
          {c.city} · {c.niche}
        </p>
        <div className="tabular mt-1.5 flex gap-4 text-[13px]">
          <span className="whitespace-nowrap">
            <b className="text-sm">{compact(c.followers)}</b> followers
          </span>
          <span className="whitespace-nowrap">
            <b className="text-sm">{c.er}%</b> ER
          </span>
        </div>
      </div>
      <div className="tabular col-start-2 sm:col-start-3 sm:text-right">
        <p className="font-display text-xl font-bold tracking-[-0.01em]">{inr(c.costInr)}</p>
        <p className="text-xs text-muted">per reel, est.</p>
        <span
          className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold text-ink ${
            c.risk === "low" ? "bg-mint" : "bg-coral"
          }`}
        >
          {c.risk === "low" ? "Low risk" : "Check"}
        </span>
      </div>
    </article>
  );
}
