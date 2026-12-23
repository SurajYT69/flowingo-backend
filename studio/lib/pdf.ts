// Report PDF drawn straight from data with jsPDF: real text, small photos, no page screenshot.
// (Screenshotting 50 creators with html-to-image took 30 s and froze the tab.)

export interface PdfCreator { name: string; sub: string; avatar: string | null; stats: [string, string][]; note: string; thumbs: (string | null)[] }
export interface PdfDoc {
  file: string; kicker: string; title: string; meta: string; figs: [string, string][];
  creators?: PdfCreator[];
  table?: { head: string[]; rows: string[][] };
  footer: [string, string];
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

const INK: [number, number, number] = [20, 18, 31], GREY: [number, number, number] = [110, 110, 120], LINE: [number, number, number] = [228, 228, 232];

export async function savePdf(d: PdfDoc) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const M = 14, R = 196, CW = R - M, BOTTOM = 297 - 18;

  // photos: usually already made by warm() while the report was open
  const cs = d.creators || [];
  const ready = await Promise.all(cs.map(async (c) => ({ av: await pic(c.avatar, true), th: await Promise.all(c.thumbs.map((t) => pic(t, false))) })));

  const text = (s: string, x: number, y: number, size: number, color = INK, bold = false, opts: { align?: "right"; maxWidth?: number } = {}) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal"); pdf.setFontSize(size); pdf.setTextColor(...color);
    pdf.text(plain(s), x, y, opts);
  };
  const rule = (y: number) => { pdf.setDrawColor(...LINE); pdf.setLineWidth(0.25); pdf.line(M, y, R, y); };
  const footer = () => {
    text(d.footer[0], M, 297 - 10, 7, GREY);
    text(d.footer[1], R, 297 - 10, 7, GREY, false, { align: "right", maxWidth: 120 });
  };

  // cover
  text(d.kicker, M, 22, 9, GREY);
  text("flowingo", R, 22, 11, INK, true, { align: "right" });
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(22); pdf.setTextColor(...INK);
  const titleLines = pdf.splitTextToSize(plain(d.title), CW - 30);
  pdf.text(titleLines, M, 32);
  let y = 32 + titleLines.length * 9;
  text(d.meta, M, y - 2, 9.5, GREY);
  rule(y + 3);
  y += 9;
  const fw = (CW - 3 * 3) / 4;
  d.figs.forEach(([k, v], i) => {
    const x = M + i * (fw + 3);
    pdf.setFillColor(244, 244, 246); pdf.roundedRect(x, y, fw, 17, 2, 2, "F");
    text(k, x + 4, y + 6, 7.5, GREY);
    text(v, x + 4, y + 13, 13, INK, true);
  });
  y += 24;

  // creators
  cs.forEach((c, i) => {
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(8);
    const note = pdf.splitTextToSize(plain(c.note), 118) as string[];
    const h = Math.max(34, 27 + note.length * 3.6) + 4;
    if (y + h > BOTTOM) { footer(); pdf.addPage(); y = 18; }
    rule(y);
    const top = y + 4;
    const { av, th } = ready[i];
    if (av) pdf.addImage(av, "JPEG", M, top, AV, AV);
    else { pdf.setFillColor(238, 238, 241); pdf.circle(M + AV / 2, top + AV / 2, AV / 2, "F"); }
    text(c.name, M + 14, top + 4.5, 11, INK, true, { maxWidth: 110 });
    text(c.sub, M + 14, top + 9.5, 8, GREY, false, { maxWidth: 110 });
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
      else { pdf.setFillColor(244, 244, 246); pdf.rect(x, top, tw, TH, "F"); }
    });
    y += h;
  });

  // campaign table
  if (d.table) {
    const cols = d.table.head.length, first = 34, w = (CW - first) / (cols - 1);
    const colX = (j: number) => (j === 0 ? M : M + first + j * w);
    const head = () => {
      d.table!.head.forEach((t, j) => text(t, j === 0 ? M : colX(j), y, 7.5, GREY, false, j === 0 ? {} : { align: "right" }));
      y += 2; rule(y); y += 5;
    };
    head();
    for (const r of d.table.rows) {
      if (y > BOTTOM) { footer(); pdf.addPage(); y = 18; head(); }
      r.forEach((t, j) => text(t, j === 0 ? M : colX(j), y, 8.5, j === 0 ? INK : GREY, j === 0, j === 0 ? { maxWidth: first - 2 } : { align: "right" }));
      y += 2.5; rule(y); y += 5;
    }
  }

  footer();
  pdf.save(plain(d.file).replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") + ".pdf");
}
