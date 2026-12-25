"use client";
/* The monthly report as the reader sees it. The same paper stands behind the private link and beside the send buttons, so nobody sends something they have not seen. */
import { VoiceBar } from "@/components/app/share-of-voice";
import { TimeChart } from "@/components/charts/time-chart";
import { Thumb } from "@/components/ui/thumb";
import { Explain } from "@/components/ui/tooltip";
import { KIND, KINDS, longDate, monthName, monthWord, prevMonth, reportWords, versus, type Brand, type Report, type ReportPost } from "@/lib/clients";
import { compact, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Sheet of paper around the report. */
export const Paper = ({ children, className }: { children: React.ReactNode; className?: string }) => <div className={cn("card-surface rounded-2xl p-5 md:p-8 lg:px-9", className)}>{children}</div>;

/** The agency's or brand's own name on top. A logo stands in its place. */
export function Letterhead({ r, brand, className }: { r: Report; brand?: Brand; className?: string }) {
  const by = brand?.name || r.name || "@" + r.username;
  return brand?.logo ? <img src={brand.logo} alt={by} className={cn("h-10 w-auto max-w-[200px] object-contain object-left", className)} /> : <p className={cn("text-ui text-muted-foreground", className)}>{by}</p>;
}

export interface Figure { label: string; value: string; note?: string; info?: string }
/** The four numbers on top. A number Instagram did not give is a dash with the reason, never a zero. */
export function figures(r: Report): Figure[] {
  const m = r.metrics;
  if (!m) return [];
  const none = m.days_saved ? "Instagram gave no number" : "Not recorded this month";
  const of = (label: string, k: "views" | "total_interactions" | "profile_views", info?: string): Figure => ({ label, info, value: compact(m[k]), note: m[k] == null ? none : versus(m[k], m.previous?.[k]) ?? undefined });
  return [
    of("Views", "views"),
    { label: "New followers", value: m.followers_gained == null ? "–" : `${m.followers_gained > 0 ? "+" : ""}${compact(m.followers_gained)}`, note: m.followers == null ? "Not recorded this month" : `${compact(m.followers)} in total` },
    of("Likes, comments, saves", "total_interactions", "Also counts shares and replies"),
    of("Profile visits", "profile_views"),
  ];
}

function Part({ title, aside, children, h: H }: { title: string; aside?: React.ReactNode; children: React.ReactNode; h: "h2" | "h3" }) {
  return (
    <section>
      <H className="text-title font-semibold tracking-[-0.015em] text-ink">{title}</H>
      {aside && <p className="mt-0.5 text-ui text-muted-foreground">{aside}</p>}
      <div className="mt-3.5">{children}</div>
    </section>
  );
}
const Nothing = ({ children }: { children: React.ReactNode }) => <p className="text-body text-muted-foreground">{children}</p>;

function Post({ p }: { p: ReportPost }) {
  const body = (
    <>
      <Thumb src={p.thumb} kind={p.kind} className="w-full rounded-xl" />
      <span className="mt-2 line-clamp-2 text-ui text-ink">{p.caption || `${KIND[p.kind] || "Post"} without a caption`}</span>
      <span className="mt-1 block text-caption text-muted-foreground">{KIND[p.kind] || "Post"}, {shortDate(p.date)}</span>
      <span className="block text-caption text-muted-foreground tnum">
        {p.views != null && <span className="block">{compact(p.views)} {p.views === 1 ? "view" : "views"}</span>}
        {p.interactions != null && <span className="block">{compact(p.interactions)} {p.interactions === 1 ? "reaction" : "reactions"}</span>}
        {p.views == null && p.interactions == null && "No numbers from Instagram"}
      </span>
    </>
  );
  return p.url ? <a href={p.url} target="_blank" rel="noreferrer noopener" className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4">{body}</a> : <div>{body}</div>;
}

/** `inPage`: the page around it already has its own title, so the headings start one step lower. */
export function ReportPaper({ r, note, brand, inPage }: { r: Report; note?: string; brand?: Brand; inPage?: boolean }) {
  const H = inPage ? "h2" : "h1", S = inPage ? "h3" : "h2";
  const m = r.metrics, p = r.posts, pl = r.plan, d = r.dms, words = Object.values(reportWords(r)), was = monthWord(prevMonth(r.month)), now = monthWord(r.month);
  const thumbs = new Map((p?.best || []).map((x) => [x.media_id, x.thumb]));
  return (
    <article className="space-y-9">
      <header>
        <Letterhead r={r} brand={brand} className={brand?.logo ? "mb-5" : "mb-1"} />
        <H className="text-head font-semibold tracking-[-0.03em] text-ink md:text-h1">Instagram report, {monthName(r.month)}</H>
        <p className="mt-1 text-ui text-muted-foreground">@{r.username}{r.running && `, up to ${longDate(r.through)}`}</p>
        {note && <p className="mt-5 max-w-[62ch] whitespace-pre-line border-l-2 border-brand pl-4 text-lead leading-[27px] text-ink">{note}</p>}
        {words.length > 0 && <p className="mt-4 max-w-[62ch] text-lead leading-[27px] text-ink-2">{words.join(". ")}</p>}
      </header>

      {m && (
        <div className="@container">
          <dl className="grid grid-cols-2 overflow-hidden rounded-2xl ring-1 ring-line @xl:grid-cols-4">
            {figures(r).map((f, i) => (
              <div key={f.label} className={cn("min-w-0 border-line p-4", i % 2 && "border-l", i > 1 && "border-t @xl:border-t-0", i > 0 && "@xl:border-l")}>
                <dt className="text-ui text-muted-foreground">{f.info ? <Explain content={f.info}>{f.label}</Explain> : f.label}</dt>
                <dd className="mt-0.5 text-h3 font-semibold tracking-[-0.02em] text-ink tnum">{f.value}</dd>
                {f.note && <dd className="text-caption text-muted-foreground tnum">{f.note}</dd>}
              </div>
            ))}
          </dl>
          <p className="mt-2.5 text-caption text-muted-foreground">
            {!m.days_saved ? "Flowingo had not started counting for this account yet" : m.previous ? `Compared with ${was}` : `${was} was not recorded in full, so there is nothing to compare with yet`}
            {m.days_saved > 0 && m.days_saved < m.days_in_month && !r.running && `. Recorded on ${m.days_saved} of ${m.days_in_month} days, so these totals are lower than the full month`}
          </p>
        </div>
      )}

      {p && (
        <Part h={S} title="Best posts" aside={p.count ? "Most reactions first: likes, comments, saves and shares together" : undefined}>
          {p.count ? (
            <div className="@container">
              <div className="grid grid-cols-2 gap-x-3 gap-y-5 @md:grid-cols-3 @2xl:grid-cols-6">{p.best.map((x) => <Post key={x.media_id} p={x} />)}</div>
              <table className="mt-7 w-full text-body">
                <caption className="sr-only">Results by type of post</caption>
                <thead><tr className="border-b border-line text-caption text-muted-foreground"><th className="py-2.5 text-left font-medium">Type</th><th className="py-2.5 pl-2 text-right font-medium">Posts</th><th className="py-2.5 pl-2 text-right font-medium">Engagement on reach</th><th className="py-2.5 pl-2 text-right font-medium">Usual views</th></tr></thead>
                <tbody>{p.formats.map((f) => <tr key={f.kind} className="border-b border-line"><td className="py-3 text-ink">{KINDS[f.kind] || f.kind}</td><td className="py-3 text-right tnum">{f.posts}</td><td className="py-3 text-right tnum">{f.engagement == null ? "–" : `${f.engagement}%`}</td><td className="py-3 text-right tnum">{compact(f.views)}</td></tr>)}</tbody>
              </table>
              <p className="mt-2.5 text-caption text-muted-foreground">Engagement on reach: out of 100 people who saw a post, how many reacted{!!p.stories && `. ${p.stories} ${p.stories === 1 ? "story" : "stories"} went out too`}</p>
            </div>
          ) : <Nothing>No posts went out in {now}</Nothing>}
        </Part>
      )}

      {m && m.daily.some((x) => x.views != null) && (
        <section className="cobalt-hero rounded-2xl p-4 md:p-5">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-3"><S className="text-lead font-medium text-white">Views per day</S>{!!p?.days.length && <span className="text-caption text-white/80">The small pictures mark the days a post went out</span>}</div>
          <TimeChart tone="hero" label="Views" height={200} data={m.daily.map((x) => ({ date: x.date, value: x.views }))} pins={(p?.days || []).map((x) => ({ id: x.id, date: x.date, kind: x.kind, url: x.url || undefined, thumb: thumbs.get(x.id) }))} />
        </section>
      )}

      {pl && (
        <Part h={S} title="The plan">
          {pl.planned ? (
            <>
              <p className="text-body text-ink tnum">{pl.posted} of {pl.planned} planned posts went out{pl.upcoming > 0 && `, ${pl.upcoming} still to come`}</p>
              <span aria-hidden className="mt-2.5 block h-2.5 overflow-hidden rounded-full bg-soft"><span className="block h-full rounded-full bg-brand" style={{ width: `${(pl.posted / pl.planned) * 100}%` }} /></span>
              {pl.missed_items.length > 0 && <p className="mt-3 text-ui text-muted-foreground">Did not go out: {pl.missed_items.map((i) => `${i.title || KIND[i.format] || i.format} (${shortDate(i.date)})`).join(", ")}</p>}
            </>
          ) : <Nothing>Nothing was planned for {now}</Nothing>}
        </Part>
      )}

      {d && (
        <Part h={S} title="Messages">
          {d.messages || d.public_replies || d.leads ? (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-4">
              {([["Messages sent", d.messages, `to ${compact(d.people)} ${d.people === 1 ? "person" : "people"}`], ["Contacts", d.leads, "left an email or phone"], ["Opened a link", d.link_opens, d.link_opens === 1 ? "person" : "people"], ["Replies", d.public_replies, "under comments"]] as const).map(([k, v, s]) => (
                <div key={k}><dt className="text-ui text-muted-foreground">{k}</dt><dd className="mt-0.5 text-h3 font-semibold tracking-[-0.02em] text-ink tnum">{compact(v)}</dd><dd className="text-caption text-muted-foreground">{s}</dd></div>
              ))}
            </dl>
          ) : <Nothing>No automatic messages went out in {now}</Nothing>}
        </Part>
      )}

      {r.competitors && (
        <Part h={S} title="Share of likes and comments" aside={r.competitors.accounts.length > 1 ? "Among the accounts compared here, not the whole market" : undefined}>
          {r.competitors.accounts.length > 1 ? <VoiceBar data={r.competitors} /> : <Nothing>No other accounts are being compared yet</Nothing>}
        </Part>
      )}
    </article>
  );
}

/** The report on one small card, for a phone: enough to see what you are about to send. */
export function ReportCard({ r, brand }: { r: Report; brand?: Brand }) {
  const w = reportWords(r), two = figures(r).slice(0, 2), pics = (r.posts?.best || []).slice(0, 4);
  const text = [w.views ?? (r.metrics ? undefined : w.followers), w.posts].filter(Boolean).join(". ");
  return (
    <section className="card-surface overflow-hidden rounded-2xl">
      <div className="px-4.5 py-4">
        <Letterhead r={r} brand={brand} className={brand?.logo ? "mb-3 h-9" : "mb-1.5"} />
        <h2 className="text-title font-semibold tracking-[-0.02em] text-ink">Instagram report, {monthName(r.month)}</h2>
        {text && <p className="mt-2 text-ui leading-[23px] text-ink-2">{text}</p>}
      </div>
      {two.length > 0 && (
        <dl className="grid grid-cols-2 border-t border-line">
          {two.map((f, i) => <div key={f.label} className={cn("px-4.5 py-3", i && "border-l border-line")}><dt className="text-caption text-muted-foreground">{f.label}</dt><dd className="text-h3 font-semibold tracking-[-0.02em] text-ink tnum">{f.value}</dd>{f.note && <dd className="text-caption text-muted-foreground tnum">{f.note}</dd>}</div>)}
        </dl>
      )}
      {pics.length > 0 && <div className={cn("grid grid-cols-4 gap-1.5 px-4.5 pb-4", !two.length && "border-t border-line pt-4")}>{pics.map((x) => <Thumb key={x.media_id} src={x.thumb} kind={x.kind} className="w-full rounded-lg" />)}</div>}
    </section>
  );
}
