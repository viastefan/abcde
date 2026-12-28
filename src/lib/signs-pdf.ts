/** Raum-Schilder zum Drucken: A4 mit vier Schildern (A6, zum Aufhängen) oder acht Aufklebern (105 × 74 mm, übliche Etikettenbögen). */
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import qrcode from "qrcode-generator";
import { S_H, S_PATH, S_W } from "./brand-s";
import { FETT, MITTEL } from "./signs-font";
import { signUrl } from "./signs";

const MM = 72 / 25.4, W = 210 * MM, H = 297 * MM;
const INK = rgb(.078, .078, .078), SOFT = rgb(.38, .4, .43), BLAU = rgb(.294, .608, .941);
export type SignSize = "schild" | "aufkleber";
type Fonts = { bold: PDFFont; text: PDFFont };

/** Zeilen, die in die Breite passen; Raumnamen werden nie getrennt, sondern kleiner. */
function lines(text: string, font: PDFFont, size: number, max: number): string[] {
  const out: string[] = []; let cur = "";
  for (const w of text.split(/\s+/)) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && font.widthOfTextAtSize(next, size) > max) { out.push(cur); cur = w; } else cur = next;
  }
  return cur ? [...out, cur] : out;
}
function fit(text: string, font: PDFFont, size: number, min: number, max: number, rows: number) {
  let s = size;
  while (s > min) { const l = lines(text, font, s, max); if (l.length <= rows && l.every((x) => font.widthOfTextAtSize(x, s) <= max)) break; s -= .5; }
  return { size: s, rows: lines(text, font, s, max).slice(0, rows) };
}
/** Fremde Zeichen, die die Schrift nicht hat, fallen weg, statt den Druck zu verhindern. */
const safe = (t: string) => t.replace(/[^\u0020-\u024F\u0400-\u045F–—‘’‚‛“”„…€]/g, "").replace(/\s+/g, " ").trim();

function code(page: PDFPage, url: string, x: number, y: number, size: number) {
  const q = qrcode(0, "M"); q.addData(url); q.make();
  const n = q.getModuleCount(), k = size / n; let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n;) {
    if (!q.isDark(r, c)) { c++; continue; }
    let e = c; while (e < n && q.isDark(r, e)) e++;
    d += `M${(c * k).toFixed(3)} ${(r * k).toFixed(3)}H${(e * k).toFixed(3)}V${((r + 1) * k).toFixed(3)}H${(c * k).toFixed(3)}Z`;
    c = e;
  }
  page.drawSvgPath(d, { x, y: y + size, color: INK });
}

function brand(page: PDFPage, f: Fonts, x: number, y: number, h: number) {
  page.drawSvgPath(S_PATH, { x, y: y + h, scale: h / S_H, color: BLAU });
  page.drawText("stundello", { x: x + (S_W / S_H) * h + h * .28, y: y + h * .2, size: h * .86, font: f.bold, color: INK });
}

export async function signsPdf(o: { company: string; site: string; rooms: { name: string; code: string }[]; size: SignSize }): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`Raum-Schilder ${o.site}`); doc.setCreator("Stundello");
  const f: Fonts = { bold: await doc.embedFont(Buffer.from(FETT, "base64"), { subset: true }), text: await doc.embedFont(Buffer.from(MITTEL, "base64"), { subset: true }) };
  const hoch = o.size === "schild", rows = hoch ? 2 : 4, per = rows * 2;
  const cw = W / 2, ch = H / rows;
  let page!: PDFPage;
  o.rooms.forEach((r, i) => {
    if (i % per === 0) {
      page = doc.addPage([W, H]);
      // Schnittmarken: feine graue Linien, die nach dem Schneiden verschwinden.
      const cut = { thickness: .4, color: rgb(.82, .83, .85), dashArray: [3, 4] };
      page.drawLine({ start: { x: cw, y: 0 }, end: { x: cw, y: H }, ...cut });
      for (let k = 1; k < rows; k++) page.drawLine({ start: { x: 0, y: k * ch }, end: { x: W, y: k * ch }, ...cut });
    }
    const n = i % per, x = (n % 2) * cw, top = H - Math.floor(n / 2) * ch, room = safe(r.name) || "Raum";
    if (hoch) {
      const p = 10 * MM, w = cw - 2 * p, q = 76 * MM;
      // Raumnamen stehen immer in einer Zeile, lange werden kleiner.
      const t = fit(room, f.bold, 29, 11, w, 1);
      let y = top - p - t.size * .8;
      for (const l of t.rows) { page.drawText(l, { x: x + p, y, size: t.size, font: f.bold, color: INK }); y -= t.size * 1.1; }
      page.drawText(fit(safe(o.site), f.text, 11.5, 8, w, 1).rows[0] || "", { x: x + p, y: y + t.size * 1.1 - 17, size: 11.5, font: f.text, color: SOFT });
      const bottom = top - ch, base = bottom + 38 * MM;
      code(page, signUrl(r.code), x + p, base, q);
      page.drawText("Etwas nicht in Ordnung?", { x: x + p, y: base - 24, size: 15, font: f.bold, color: INK });
      page.drawText("Mit der Handykamera scannen und melden.", { x: x + p, y: base - 39, size: 10, font: f.text, color: SOFT });
      page.drawText("Something wrong? Scan to report.", { x: x + p, y: base - 53, size: 10, font: f.text, color: SOFT });
      brand(page, f, x + p, bottom + 7.5 * MM, 12);
      const c = safe(o.company), cs = 9; const cwid = f.text.widthOfTextAtSize(c, cs);
      if (cwid < w - 80) page.drawText(c, { x: x + cw - p - cwid, y: bottom + 7.5 * MM + 2.4, size: cs, font: f.text, color: SOFT });
    } else {
      const p = 7 * MM, q = 40 * MM, bottom = top - ch, tx = x + p + q + 6 * MM, w = cw - (tx - x) - p;
      code(page, signUrl(r.code), x + p, bottom + (ch - q) / 2, q);
      const t = fit(room, f.bold, 16, 7.5, w, 1);
      let y = bottom + (ch + q) / 2 - t.size * .8;
      for (const l of t.rows) { page.drawText(l, { x: tx, y, size: t.size, font: f.bold, color: INK }); y -= t.size * 1.12; }
      y -= 6;
      for (const l of lines("Etwas nicht in Ordnung? Scannen und melden.", f.text, 8.6, w)) { page.drawText(l, { x: tx, y, size: 8.6, font: f.text, color: SOFT }); y -= 11; }
      y -= 3;
      for (const l of lines("Scan to report.", f.text, 8.6, w)) { page.drawText(l, { x: tx, y, size: 8.6, font: f.text, color: SOFT }); y -= 11; }
      brand(page, f, tx, bottom + (ch - q) / 2, 9.5);
    }
  });
  return doc.save();
}
