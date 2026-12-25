// Report PDF drawn straight from data with jsPDF: real text, small photos, no page screenshot.
// (Screenshotting 50 creators with html-to-image took 30 s and froze the tab.)

export interface PdfCreator { name: string; handle: string; sub: string; avatar: string | null; stats: [string, string][]; note: string; thumbs: (string | null)[] }
export interface PdfDoc {
  file: string; kicker: string; title: string; meta: string;
  /** The blue box on top: one sentence with the number that matters, and up to three more numbers beside it. */
  hero: { top: string; big: string; bottom: string }; figs: [string, string][];
  creators?: PdfCreator[];
  /** The first two columns are words, the others numbers. `sub`: the @name under the name. */
  table?: { head: string[]; rows: { cells: string[]; sub: string }[] };
  footer: string;
}

/** Built-in PDF fonts only know Latin-1: fold fancy Unicode letters (𝐕 → V), ₹ → Rs, drop emoji. */
export function plain(s: string) {
  return s.normalize("NFKC").replace(/₹/g, "Rs ").replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "").replace(/\s{2,}/g, " ").trim();
}

const PX = 8; // image pixels per mm: sharp enough for print, small file

/** Decode off the main thread, already shrunk to 300 px wide: Instagram photos are often 3000 px+,
 *  and decoding 200 of those at full size on the main thread froze the tab for 10 s. */
export async function loadImg(src: string | null, width = 240): Promise<ImageBitmap | null> {
  if (!src) return null;
  try {
    const blob = await (await fetch(src)).blob(); // same-origin /img, served from the browser cache
    return await createImageBitmap(blob, { resizeWidth: width, resizeQuality: "medium" });
  } catch { return null; }
}

/** Cover-crop an image to w×h mm (circle for avatars) on white, as a small JPEG. */
export function crop(im: ImageBitmap, w: number, h: number, round = false) {
  const c = document.createElement("canvas");
  c.width = Math.round(w * PX); c.height = Math.round(h * PX);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  if (round) { g.beginPath(); g.arc(c.width / 2, c.height / 2, c.width / 2, 0, Math.PI * 2); g.clip(); }
  const s = Math.max(c.width / im.width, c.height / im.height);
  g.drawImage(im, (c.width - im.width * s) / 2, (c.height - im.height * s) / 2, im.width * s, im.height * s);
  return c.toDataURL("image/jpeg", 0.85);
}

const AV = 11, TW = 17.5, TH = TW * 1.25; // avatar and thumbnail size, mm
const pics = new Map<string, Promise<string | null>>();
/** Ready-to-place JPEG for a photo, made once and kept: warm() starts these while the report is on screen. */
function pic(src: string | null, avatar: boolean): Promise<string | null> {
  if (!src) return Promise.resolve(null);
  const k = (avatar ? "a:" : "t:") + src;
  if (!pics.has(k)) pics.set(k, loadImg(src).then((im) => {
    if (!im) return null;
    const out = avatar ? crop(im, AV, AV, true) : crop(im, TW, TH);
    im.close();
    return out;
  }));
  return pics.get(k)!;
}
export function warm(d: PdfDoc) {
  for (const c of d.creators || []) { pic(c.avatar, true); c.thumbs.forEach((t) => pic(t, false)); }
}

type C3 = [number, number, number];
const INK: C3 = [15, 20, 38], GREY: C3 = [83, 91, 115], LINE: C3 = [226, 229, 238], SOFT: C3 = [241, 243, 248], COBALT: C3 = [27, 54, 209], WHITE: C3 = [255, 255, 255], PALE: C3 = [214, 221, 250];

export async function savePdf(d: PdfDoc) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const M = 14, R = 196, CW = R - M, BOTTOM = 297 - 18;

  // photos: usually already made by warm() while the report was open
  const cs = d.creators || [];
  const ready = await Promise.all(cs.map(async (c) => ({ av: await pic(c.avatar, true), th: await Promise.all(c.thumbs.map((t) => pic(t, false))) })));

  const text = (s: string, x: number, y: number, size: number, color: C3 = INK, bold = false, opts: { align?: "right"; maxWidth?: number } = {}) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal"); pdf.setFontSize(size); pdf.setTextColor(...color);
    pdf.text(plain(s), x, y, opts);
  };
  const rule = (y: number) => { pdf.setDrawColor(...LINE); pdf.setLineWidth(0.25); pdf.line(M, y, R, y); };
  const fit = (s: string, w: number, size: number, bold = false) => { // one line, cut with "..." when too wide
    pdf.setFont("helvetica", bold ? "bold" : "normal"); pdf.setFontSize(size);
    let p = plain(s);
    if (pdf.getTextWidth(p) <= w) return p;
    while (p.length > 1 && pdf.getTextWidth(p + "...") > w) p = p.slice(0, -1);
    return p.trimEnd() + "...";
  };

  // cover
  text(d.kicker, M, 22, 9.5, GREY);
  text("flowingo", R, 22, 11, INK, true, { align: "right" });
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(22); pdf.setTextColor(...INK);
  const titleLines = pdf.splitTextToSize(plain(d.title) || "Flowingo", CW - 30);
  pdf.text(titleLines, M, 32);
  let y = 32 + titleLines.length * 9;
  text(d.meta, M, y - 2, 9.5, GREY);
  y += 4;
  pdf.setFillColor(...COBALT); pdf.roundedRect(M, y, CW, 29, 4, 4, "F");
  text(d.hero.top, M + 7, y + 8.5, 9.5, PALE);
  text(d.hero.big, M + 7, y + 18, 20, WHITE, true);
  text(d.hero.bottom, M + 7, y + 24.5, 9.5, PALE);
  let right = R - 7; // the other numbers stand at the right end, each as wide as its words
  for (const [k, v] of [...d.figs].reverse()) {
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(8);
    const wk = pdf.getTextWidth(plain(k));
    pdf.setFont("helvetica", "bold"); pdf.setFontSize(13);
    right -= Math.max(wk, pdf.getTextWidth(plain(v)));
    text(k, right, y + 10.5, 8, PALE);
    text(v, right, y + 18, 13, WHITE, true);
    right -= 7;
  }
  y += 37;

  // creators
  cs.forEach((c, i) => {
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(8);
    const note = pdf.splitTextToSize(plain(c.note), 118) as string[];
    const h = Math.max(34, 27 + note.length * 3.6) + 4;
    if (y + h > BOTTOM) { pdf.addPage(); y = 18; }
    rule(y);
    const top = y + 4;
    const { av, th } = ready[i];
    if (av) pdf.addImage(av, "JPEG", M, top, AV, AV);
    else { pdf.setFillColor(...SOFT); pdf.circle(M + AV / 2, top + AV / 2, AV / 2, "F"); }
    text(fit(plain(c.name) ? c.name : c.handle, 104, 11, true), M + 14, top + 4.5, 11, INK, true); // a name in another script has no letters in this font
    text(fit(c.sub, 104, 8), M + 14, top + 9.5, 8, GREY);
    c.stats.forEach(([k, v], j) => {
      text(k, M + j * 30, top + 17, 7, GREY);
      text(v, M + j * 30, top + 22, 10, INK, true);
    });
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(8); pdf.setTextColor(...GREY);
    pdf.text(note, M, top + 28);
    const tw = TW, tg = 1.5;
    th.forEach((t, j) => {
      const x = R - 3 * tw - 2 * tg + j * (tw + tg);
      if (t) pdf.addImage(t, "JPEG", x, top, tw, TH);
      else { pdf.setFillColor(...SOFT); pdf.rect(x, top, tw, TH, "F"); }
    });
    y += h;
  });

  // campaign table
  if (d.table) {
    const n = d.table.head.length, name = 46, what = 24, w = (CW - name - what) / (n - 2);
    const at = (j: number) => (j === 0 ? M : j === 1 ? M + name : M + name + what + (j - 1) * w); // words start here, numbers end here
    const small = (t: string, room: number, size: number, bold = false) => { // an @name or an amount is never cut: it gets smaller until it fits
      pdf.setFont("helvetica", bold ? "bold" : "normal"); pdf.setFontSize(size);
      return Math.max(5, Math.min(size, size * room / (pdf.getTextWidth(plain(t)) || 1)));
    };
    const cell = (t: string, j: number, size: number, color: C3, bold = false) => (j > 1 ? text(t, at(j), y, small(t, w - 2, size, bold), color, bold, { align: "right" }) : text(fit(t, (j ? what : name) - 2, size, bold), at(j), y, size, color, bold));
    const head = () => { d.table!.head.forEach((t, j) => cell(t, j, 7.5, GREY)); y += 2; rule(y); y += 5.5; };
    head();
    for (const r of d.table.rows) {
      if (y + 4 > BOTTOM) { pdf.addPage(); y = 18; head(); }
      const strange = !plain(r.cells[0]); // a name in another script has no letters in this font: then the @name stands alone
      r.cells.forEach((t, j) => cell(j === 0 && strange ? r.sub : t, j, 8.5, j === 0 ? INK : GREY, j === 0));
      if (r.sub && !strange) { y += 3.8; text(r.sub, M, y, small(r.sub, name - 2, 7.5), GREY); }
      y += 2.8; rule(y); y += 5.5;
    }
  }

  const pages = pdf.getNumberOfPages();
  for (let i = 1; i <= pages; i++) { pdf.setPage(i); text(d.footer, M, 297 - 10, 7.5, GREY); text(`${i} of ${pages}`, R, 297 - 10, 7.5, GREY, false, { align: "right" }); }
  pdf.save((plain(d.file).replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "flowingo") + ".pdf");
}
