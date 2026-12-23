"use client";
// The monthly client report as the client reads it. Used by the private link and by the preview in the dashboard.
import { compact, shortDate } from "@/lib/format";
import { KIND, KINDS, longDate, monthName, prevMonth, type Brand, type Report, type ReportPost } from "@/lib/clients";
import { PostPin, TimeChart } from "@/components/charts/time-chart";
import { StatGrid, type StatProps } from "@/components/ui/stat";
import { VoiceBar } from "@/components/app/share-of-voice";
import { cn } from "@/lib/utils";

function Part({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-title font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        {aside && <span className="text-caption text-muted-foreground">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Post({ p }: { p: ReportPost }) {
  const body = (
    <>
      <PostPin thumb={p.thumb} className="w-full rounded-lg" />
      <span className="mt-2 block text-caption text-muted-foreground">{KIND[p.kind] || p.kind}, {shortDate(p.date)}</span>
      <span className="mt-0.5 line-clamp-2 text-ui leading-snug text-ink">{p.caption || "No caption"}</span>
      <span className="mt-1 block text-caption text-ink-2 tnum">{p.interactions == null ? "No numbers" : `${compact(p.interactions)} interactions`}</span>
    </>
  );
  return p.url ? <a href={p.url} target="_blank" rel="noreferrer noopener" className="group block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">{body}</a> : <div>{body}</div>;
}

export function ReportPaper({ r, note, brand }: { r: Report; note?: string; brand?: Brand }) {
  const m = r.metrics, p = r.posts, pl = r.plan, d = r.dms, was = monthName(prevMonth(r.month)).split(" ")[0];
  const by = brand?.name || r.name || "@" + r.username;
  const stat = (label: string, k: "views" | "total_interactions" | "profile_views" | "website_clicks", info: string): StatProps =>
    ({ label, value: m?.[k] == null ? null : compact(m[k]), cur: m?.[k], prev: m?.previous?.[k], changeLabel: `vs ${was}`, info, note: !m?.days_saved ? "Not recorded this month" : m[k] == null ? "Instagram gave no number" : m.previous ? undefined : `No full ${was} to compare` });
  const thumbs = new Map((p?.best || []).map((x) => [x.media_id, x.thumb]));
  return (
    <article className="space-y-9">
      <header>
        {brand?.logo ? <img src={brand.logo} alt={by} className="mb-6 h-10 w-auto max-w-[200px] object-contain object-left" /> : (brand?.name || r.name) && <p className="mb-6 text-lead font-semibold text-ink">{by}</p>}
        <h1 className="font-display text-[28px] font-semibold leading-[34px] tracking-[-0.03em] text-ink md:text-h1">Instagram report, {monthName(r.month)}</h1>
        <p className="mt-1.5 text-ui text-muted-foreground">@{r.username}{r.running && `, up to ${longDate(r.through)}`}</p>
        {note && <p className="mt-5 max-w-[68ch] whitespace-pre-line border-l-2 border-brand pl-4 text-body text-ink">{note}</p>}
        {r.summary.length > 0 && <div className="mt-5 max-w-[68ch] space-y-1 text-lead leading-relaxed text-ink-2">{r.summary.map((s) => <p key={s}>{s}</p>)}</div>}
      </header>

      {m && (
        <div className="space-y-4">
          <StatGrid items={[
            stat("Views", "views", "How many times posts, reels and stories were seen"),
            { label: "Followers gained", value: m.followers_gained == null ? null : `${m.followers_gained > 0 ? "+" : ""}${compact(m.followers_gained)}`, note: m.followers == null ? "Not recorded this month" : `${compact(m.followers)} in total` },
            stat("Interactions", "total_interactions", "Likes, comments, saves, shares and replies"),
            stat("Profile visits", "profile_views", "Times someone opened the profile"),
          ]} />
          {m.daily.some((x) => x.views != null) && (
            <section className="cobalt-hero rounded-2xl p-5">
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-3 text-ui"><h2 className="font-medium text-white">Views per day</h2>{!!p?.days.length && <span className="text-caption text-white/70">Tiles mark the days a post went live</span>}</div>
              <TimeChart tone="hero" label="Views" height={200} data={m.daily.map((x) => ({ date: x.date, value: x.views }))} pins={(p?.days || []).map((x) => ({ id: x.id, date: x.date, kind: x.kind, url: x.url || undefined, thumb: thumbs.get(x.id) }))} />
            </section>
          )}
          {m.days_saved > 0 && m.days_saved < m.days_in_month && !r.running && <p className="text-caption text-muted-foreground">Recorded on {m.days_saved} of {m.days_in_month} days, so these totals are lower than the full month</p>}
        </div>
      )}

      {p && (
        <Part title="Best posts" aside={`${p.count} ${p.count === 1 ? "post" : "posts"}${p.stories ? ` and ${p.stories} ${p.stories === 1 ? "story" : "stories"}` : ""} this month`}>
          {p.count ? (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">{p.best.map((x) => <Post key={x.media_id} p={x} />)}</div>
              <div className="mt-6 overflow-x-auto">
                <table className="w-full text-ui">
                  <thead><tr className="border-b border-line text-left text-caption text-muted-foreground"><th className="py-2 font-normal">Format</th><th className="py-2 text-right font-normal">Posts</th><th className="py-2 text-right font-normal">Engagement on reach</th><th className="py-2 text-right font-normal">Usual views</th></tr></thead>
                  <tbody>{p.formats.map((f) => <tr key={f.kind} className="border-b border-line last:border-0"><td className="py-2.5 text-ink">{KINDS[f.kind] || f.kind}</td><td className="py-2.5 text-right tnum">{f.posts}</td><td className="py-2.5 text-right tnum">{f.engagement == null ? "–" : `${f.engagement}%`}</td><td className="py-2.5 text-right tnum">{compact(f.views)}</td></tr>)}</tbody>
                </table>
              </div>
            </>
          ) : <p className="text-ui text-muted-foreground">No posts went live this month</p>}
        </Part>
      )}

      {pl && (
        <Part title="Content plan">
          {pl.planned ? (
            <>
              <div className="flex items-center gap-4">
                <span role="img" aria-label={`${pl.posted} of ${pl.planned} planned posts published`} className="h-3 flex-1 overflow-hidden rounded-full bg-soft"><span className="block h-full rounded-full bg-brand bg-(image:--cobalt-bar)" style={{ width: `${(pl.posted / pl.planned) * 100}%` }} /></span>
                <span className="text-ui text-ink tnum">{pl.posted} of {pl.planned} published</span>
              </div>
              {pl.missed_items.length > 0 && <p className="mt-3 text-ui text-muted-foreground">Not published: {pl.missed_items.map((i) => `${i.title || KIND[i.format] || i.format} (${shortDate(i.date)})`).join(", ")}</p>}
              {pl.upcoming > 0 && <p className="mt-1 text-ui text-muted-foreground">{pl.upcoming} still to come</p>}
            </>
          ) : <p className="text-ui text-muted-foreground">No plan was made for this month</p>}
        </Part>
      )}

      {d && (
        <Part title="Direct messages">
          {d.messages || d.public_replies || d.leads ? (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
              {([["Messages sent", d.messages, `to ${compact(d.people)} ${d.people === 1 ? "person" : "people"}`], ["Leads", d.leads, "left an email or phone"], ["Opened a link", d.link_opens, d.link_opens === 1 ? "person" : "people"], ["Public replies", d.public_replies, "under comments"]] as const).map(([k, v, s]) => (
                <div key={k}><dt className="text-ui text-muted-foreground">{k}</dt><dd className="mt-1 text-kpi font-medium tracking-[-0.02em] text-ink tnum">{compact(v)}</dd><dd className="text-caption text-muted-foreground">{s}</dd></div>
              ))}
            </dl>
          ) : <p className="text-ui text-muted-foreground">No automatic messages were sent this month</p>}
        </Part>
      )}

      {r.competitors && (
        <Part title="Share of likes and comments" aside="Among the accounts tracked, not the whole market">
          {r.competitors.accounts.length > 1 ? <VoiceBar data={r.competitors} /> : <p className="text-ui text-muted-foreground">No competitors are tracked for this account yet</p>}
        </Part>
      )}
    </article>
  );
}

/** Sheet of paper around the report. */
export const Paper = ({ children, className }: { children: React.ReactNode; className?: string }) => <div className={cn("card-surface p-5 sm:p-8", className)}>{children}</div>;
