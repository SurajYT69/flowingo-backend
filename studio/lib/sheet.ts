// PDF for audits and client reports: a stack of blocks drawn with jsPDF (real text, small pictures). Creator lists use pdf.ts.
import { compact, shortDate } from "./format";
import { crop, loadImg, plain } from "./pdf";
import { AREA, KIND, KINDS, longDate, monthName, patternText, prevMonth, type AuditDetail, type AuditResult, type Brand, type Report } from "./clients";

type Block =
  | { t: "h"; text: string } | { t: "p"; text: string; grey?: boolean }
  | { t: "figs"; items: [string, string, string?][] }
  | { t: "table"; head: string[]; rows: string[][]; first?: number }
  | { t: "bars"; rows: { label: string; part: number; text: string; own?: boolean }[] }
  | { t: "days"; data: { date: string; value: number | null }[] }
  | { t: "pics"; items: { src: string | null; title: string; sub: string }[] };
interface Sheet { file: string; logo?: string | null; kicker: string; title: string; meta: string; blocks: Block[]; footer: string }

type C3 = [number, number, number];
const INK: C3 = [15, 20, 38], GREY: C3 = [100, 106, 122], LINE: C3 = [226, 229, 238], COBALT: C3 = [27, 54, 209], SOFT: C3 = [243, 245, 251];

export async function saveSheet(d: Sheet) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const M = 16, R = 194, W = R - M, BOTTOM = 276;
  let y = 20;
  const font = (size: number, color: C3 = INK, bold = false) => { pdf.setFont("helvetica", bold ? "bold" : "normal"); pdf.setFontSize(size); pdf.setTextColor(...color); };
  const text = (s: string, x: number, yy: number, size: number, color: C3 = INK, bold = false, right = false) => { font(size, color, bold); pdf.text(plain(s), x, yy, right ? { align: "right" } : {}); };
  const fit = (s: string, w: number, size: number, bold = false) => { // one line, cut with "..." when too wide
    font(size, INK, bold);
    let p = plain(s);
    if (pdf.getTextWidth(p) <= w) return p;
    while (p.length > 1 && pdf.getTextWidth(p + "...") > w) p = p.slice(0, -1);
    return p.trimEnd() + "...";
  };
  const wrap = (s: string, w: number, size: number, max = 99) => { font(size); return (pdf.splitTextToSize(plain(s), w) as string[]).slice(0, max); };
  const room = (h: number) => { if (y + h > BOTTOM) { pdf.addPage(); y = 20; } };
  const rule = () => { pdf.setDrawColor(...LINE); pdf.setLineWidth(0.25); pdf.line(M, y, R, y); };

  if (d.logo) {
    const im = await loadImg(d.logo, 480);
    if (im) { const k = Math.min(48 / im.width, 14 / im.height); pdf.addImage(d.logo, "PNG", M, 14, im.width * k, im.height * k); y = 14 + im.height * k + 12; im.close(); }
  }
  text(d.kicker, M, y, 9.5, GREY); y += 9;
  for (const l of wrap(d.title, W, 22, 2)) { text(l, M, y, 22, INK, true); y += 9; }
  text(d.meta, M, y - 1, 9.5, GREY); y += 8;

  for (const b of d.blocks) {
    if (b.t === "h") { room(24); y += 4; rule(); y += 8; text(b.text, M, y, 12.5, INK, true); y += 6; }
    else if (b.t === "p") {
      for (const l of wrap(b.text, W, 10)) { room(5); text(l, M, y, 10, b.grey ? GREY : INK); y += 5; }
      y += 1.5;
    } else if (b.t === "figs") {
      const cols = Math.min(4, b.items.length), w = (W - 3 * (cols - 1)) / cols;
      for (let i = 0; i < b.items.length; i += cols) {
        room(24);
        b.items.slice(i, i + cols).forEach(([k, v, sub], j) => {
          const x = M + j * (w + 3);
          pdf.setFillColor(...SOFT); pdf.roundedRect(x, y, w, 20, 2, 2, "F");
          text(fit(k, w - 6, 7.5), x + 3, y + 5.5, 7.5, GREY); text(fit(v, w - 6, 14, true), x + 3, y + 12.5, 14, INK, true);
          if (sub) text(fit(sub, w - 6, 7), x + 3, y + 17, 7, GREY);
        });
        y += 23;
      }
      y += 2;
    } else if (b.t === "table") {
      const n = b.head.length, first = b.first ?? 58, w = n > 1 ? (W - first) / (n - 1) : 0;
      const head = () => { b.head.forEach((t, j) => text(fit(t, (j ? w : first) - 2, 8), j ? M + first + j * w : M, y, 8, GREY, false, !!j)); y += 2; rule(); y += 5; };
      room(b.rows.length <= 10 ? 10 + b.rows.length * 7.5 : 26); head(); // a short table is never split
      for (const r of b.rows) {
        if (y + 6 > BOTTOM) { pdf.addPage(); y = 20; head(); }
        r.forEach((t, j) => text(fit(t, (j ? w : first) - 2, 9), j ? M + first + j * w : M, y, 9, j ? GREY : INK, false, !!j));
        y += 2.5; rule(); y += 5;
      }
      y += 1;
    } else if (b.t === "bars") {
      for (const r of b.rows) {
        room(8);
        text(fit(r.label, 48, 9, r.own), M, y + 3, 9, INK, r.own);
        pdf.setFillColor(...SOFT); pdf.roundedRect(M + 52, y, 96, 4, 1, 1, "F");
        if (r.part > 0) { pdf.setFillColor(...(r.own === false ? ([160, 166, 184] as C3) : COBALT)); pdf.roundedRect(M + 52, y, Math.max(1.5, 96 * Math.min(1, r.part)), 4, 1, 1, "F"); }
        text(r.text, R, y + 3.3, 9, INK, false, true); y += 8;
      }
      y += 2;
    } else if (b.t === "days") {
      room(44);
      const top = Math.max(1, ...b.data.map((p) => p.value ?? 0)), w = W / b.data.length, H = 30;
      b.data.forEach((p, i) => { if (p.value) { const h = Math.max(0.4, (p.value / top) * H); pdf.setFillColor(...COBALT); pdf.rect(M + i * w + w * 0.15, y + H - h, w * 0.7, h, "F"); } });
      y += H; rule(); y += 4;
      text(shortDate(b.data[0].date), M, y, 7.5, GREY); text(`Best day ${compact(top)}`, (M + R) / 2 - 12, y, 7.5, GREY); text(shortDate(b.data[b.data.length - 1].date), R, y, 7.5, GREY, false, true); y += 6;
    } else {
      const cols = 6, g = 3, w = (W - g * (cols - 1)) / cols, h = w * 1.25;
      const ims = await Promise.all(b.items.slice(0, cols).map((p) => loadImg(p.src)));
      room(h + 16);
      b.items.slice(0, cols).forEach((p, i) => {
        const x = M + i * (w + g), im = ims[i];
        if (im) { pdf.addImage(crop(im, w, h), "JPEG", x, y, w, h); im.close(); } else { pdf.setFillColor(...SOFT); pdf.rect(x, y, w, h, "F"); }
        text(fit(p.title, w, 7.5, true), x, y + h + 4.5, 7.5, INK, true); text(fit(p.sub, w, 7), x, y + h + 8.5, 7, GREY);
      });
      y += h + 17;
    }
  }
  const pages = pdf.getNumberOfPages();
  for (let i = 1; i <= pages; i++) { pdf.setPage(i); text(d.footer, M, 287, 7.5, GREY); text(`${i} of ${pages}`, R, 287, 7.5, GREY, false, true); }
  pdf.save(plain(d.file).replace(/[^\w.\- ]+/g, "").trim().replace(/\s+/g, "-") + ".pdf");
}

const num = (n: number | null | undefined) => (n == null ? "Not available" : compact(n));
const pc = (n: number | null | undefined) => (n == null ? "Not available" : `${n}%`);

export function reportSheet(r: Report, note: string, brand: Brand): Sheet {
  const b: Block[] = [], m = r.metrics, p = r.posts, was = monthName(prevMonth(r.month)).split(" ")[0];
  const vs = (k: "views" | "total_interactions" | "profile_views" | "website_clicks") => (m?.previous?.[k] != null ? `${compact(m.previous[k])} in ${was}` : undefined);
  if (note) b.push({ t: "p", text: note });
  r.summary.forEach((s) => b.push({ t: "p", text: s, grey: !!note }));
  if (m) {
    b.push({ t: "h", text: "Numbers" }, { t: "figs", items: [["Views", num(m.views), vs("views")], ["Followers gained", m.followers_gained == null ? "Not available" : (m.followers_gained > 0 ? "+" : "") + compact(m.followers_gained), m.followers != null ? `${compact(m.followers)} in total` : undefined],
      ["Interactions", num(m.total_interactions), vs("total_interactions")], ["Profile visits", num(m.profile_views), vs("profile_views")]] });
    if (m.daily.some((d) => d.views)) b.push({ t: "p", text: "Views per day", grey: true }, { t: "days", data: m.daily.map((d) => ({ date: d.date, value: d.views })) });
    if (m.days_saved < m.days_in_month && !r.running) b.push({ t: "p", grey: true, text: `Recorded on ${m.days_saved} of ${m.days_in_month} days, so these totals are lower than the full month.` });
  }
  if (p?.count) {
    b.push({ t: "h", text: "Best posts" }, { t: "pics", items: p.best.map((x) => ({ src: x.thumb, title: `${KIND[x.kind] || x.kind}, ${shortDate(x.date)}`, sub: x.interactions != null ? `${compact(x.interactions)} interactions` : "" })) },
      { t: "table", head: ["Format", "Posts", "Engagement on reach", "Usual views"], rows: p.formats.map((f) => [KINDS[f.kind] || f.kind, String(f.posts), pc(f.engagement), num(f.views)]) });
  }
  if (r.plan?.planned) {
    b.push({ t: "h", text: "Content plan" }, { t: "bars", rows: [{ label: "Planned posts published", part: r.plan.posted / r.plan.planned, text: `${r.plan.posted} of ${r.plan.planned}` }] });
    if (r.plan.missed_items.length) b.push({ t: "table", head: ["Not published", "Planned for"], first: 130, rows: r.plan.missed_items.map((i) => [i.title || KIND[i.format] || i.format, shortDate(i.date)]) });
  }
  if (r.dms) b.push({ t: "h", text: "Direct messages" }, { t: "figs", items: [["Messages sent", compact(r.dms.messages), `to ${compact(r.dms.people)} people`], ["Leads", compact(r.dms.leads), "left an email or phone"], ["Opened a link", compact(r.dms.link_opens), "people"], ["Public replies", compact(r.dms.public_replies), "under comments"]] });
  const v = r.competitors?.accounts.filter((a) => a.interactions_share != null) || [];
  if (v.length > 1) b.push({ t: "h", text: "Share of likes and comments" }, { t: "p", grey: true, text: "Between this account and the competitors tracked, not the whole market." },
    { t: "bars", rows: v.map((a) => ({ label: "@" + a.username, part: (a.interactions_share || 0) / 100, text: `${a.at_least ? "at least " : ""}${a.interactions_share}%`, own: a.own })) }, ...r.competitors!.notes.map((t) => ({ t: "p" as const, text: t, grey: true })));
  return { file: `${r.username} ${r.month} report`, logo: brand.logo, kicker: brand.name || r.name || "Monthly report", title: `Instagram report, ${monthName(r.month)}`,
    meta: `@${r.username}${r.running ? `, up to ${longDate(r.through)}` : ""}`, blocks: b, footer: "From Instagram's own insights. Made with Flowingo" };
}

export function auditSheet(a: AuditResult, d: AuditDetail): Sheet {
  const b: Block[] = [], e = a.engagement;
  b.push({ t: "figs", items: [["Audit score", a.overall_score == null ? "–" : `${a.overall_score} of 100`], ["Followers", num(a.growth?.followers_now)], ["Engagement on followers", pc(e.er_median_pct), e.benchmark_er_pct != null ? `usual ${e.benchmark_er_pct}%` : undefined], ["To fix", String(a.findings.filter((f) => f.impact !== "opportunity").length)]] },
    { t: "h", text: "Score by section" }, { t: "bars", rows: Object.entries(a.section_scores).filter(([, v]) => v != null).map(([k, v]) => ({ label: AREA[k] || k, part: (v as number) / 100, text: String(v) })) });
  for (const [title, imp] of [["Fix first", "high"], ["Then", "medium"], ["Keep doing", "opportunity"]] as const) {
    const fs = a.findings.filter((f) => f.impact === imp);
    if (fs.length) { b.push({ t: "h", text: title }); fs.forEach((f) => { b.push({ t: "p", text: `${AREA[f.area] || f.area}: ${f.issue}` }); if (f.basis) b.push({ t: "p", text: "Source: " + f.basis, grey: true }); }); }
  }
  const rivals = a.competitors.filter((c) => !c.error);
  if (rivals.length) b.push({ t: "h", text: "Next to competitors" }, { t: "table", head: ["Account", "Followers", "Engagement", "Reel views", "Posts a week"],
    rows: [{ username: a.username, followers: a.growth?.followers_now, er_median_pct: e.er_median_pct, reel_views_median: d.runs[0]?.views_median, posts_per_week: d.runs[0]?.posts_per_week }, ...rivals].map((c) => ["@" + c.username, num(c.followers), pc(c.er_median_pct), num(c.reel_views_median), c.posts_per_week == null ? "–" : String(c.posts_per_week)]) });
  if (a.winning_formula?.recipe?.length) { b.push({ t: "h", text: "What their best posts share" }); a.winning_formula.recipe.forEach((s) => b.push({ t: "p", text: patternText(s) })); }
  if (d.runs.length > 1) b.push({ t: "h", text: "Audits so far" }, { t: "table", head: ["Date", "Score", "Followers", "Engagement", "Problems"], rows: d.runs.slice(0, 12).map((r) => [longDate(r.at), String(r.score ?? "–"), num(r.followers), pc(r.er_pct), String(r.problems)]) });
  return { file: `${a.username} audit ${a.audited_at.slice(0, 10)}`, kicker: "Instagram audit", title: a.name || "@" + a.username, meta: `@${a.username}, ${longDate(a.audited_at)}. ${a.level === 2 ? "Public data and private insights" : "Public data only"}`, blocks: b, footer: "Made with Flowingo" };
}
