/**
 * Raum-Schilder zum Drucken (neu seit 28.12.2026, 12:26: „viel moderner und besser in der Darstellung").
 *  schild      A4 mit vier Schildern in A6: himmelblaue Fläche, große Frage, Code auf weißer Karte
 *  aufkleber   acht Aufkleber 105 × 74 mm (übliche Etikettenbögen), weiß und sparsam mit Tinte
 */
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { S_H, S_PATH, S_W } from "./brand-s";
import { EXTRA, FETT, MITTEL } from "./signs-font";
import { signUrl } from "./signs";
import { signQr } from "./signs-qr";

const MM = 72 / 25.4, W = 210 * MM, H = 297 * MM;
const INK = rgb(.078, .078, .078), SOFT = rgb(.38, .4, .43), BLAU = rgb(.294, .608, .941), WEISS = rgb(1, 1, 1);
export type SignSize = "schild" | "aufkleber";
/** `extra` (800) nur für die Frage oben und den Raum unten (Stefan, 30.12.2026: „Ausnahme, fetter"). */
type Fonts = { bold: PDFFont; text: PDFFont; extra: PDFFont };
/** Die fette Schrift kennt kein Kyrillisch: solche Raumnamen bleiben in der bisherigen Stärke, statt Lücken zu zeigen. */
function fat(f: Fonts, text: string): PDFFont {
  const known = new Set(f.extra.getCharacterSet());
  return [...text].every((c) => known.has(c.codePointAt(0)!)) ? f.extra : f.bold;
}

/** Passt immer in eine Zeile: lange Raumnamen werden kleiner, nie getrennt. */
function one(text: string, font: PDFFont, size: number, min: number, max: number) {
  let s = size, t = text;
  while (s > min && font.widthOfTextAtSize(t, s) > max) s -= .25;
  while (t.length > 3 && font.widthOfTextAtSize(t, s) > max) t = t.slice(0, -1);
  return { size: s, text: t.trim() };
}
/** Fremde Zeichen, die die Schrift nicht hat, fallen weg, statt den Druck zu verhindern. */
const safe = (t: string) => t.replace(/[^\u0020-\u024F\u0400-\u045F–—‘’‚‛“”„…€]/g, "").replace(/\s+/g, " ").trim();

/** Rechteck mit runden Ecken; x, y ist die linke obere Ecke. */
function round(page: PDFPage, x: number, y: number, w: number, h: number, r: number, color = WEISS, opacity = 1) {
  const k = r * .4477;
  page.drawSvgPath(`M${r} 0H${w - r}C${w - k} 0 ${w} ${k} ${w} ${r}V${h - r}C${w} ${h - k} ${w - k} ${h} ${w - r} ${h}H${r}C${k} ${h} 0 ${h - k} 0 ${h - r}V${r}C0 ${k} ${k} 0 ${r} 0Z`, { x, y, color, opacity });
}
/** Der Code mit dem S in der Mitte; x, y ist die linke obere Ecke. */
function code(page: PDFPage, url: string, x: number, y: number, size: number) {
  const q = signQr(url), k = size / q.n;
  page.drawSvgPath(q.d, { x, y, scale: k, color: INK });
  const h = 5.4 * k, w = (S_W / S_H) * h;
  page.drawSvgPath(S_PATH, { x: x + (size - w) / 2, y: y - (size - h) / 2, scale: h / S_H, color: BLAU });
}
function brand(page: PDFPage, f: Fonts, x: number, y: number, h: number, s = BLAU, t = INK) {
  page.drawSvgPath(S_PATH, { x, y: y + h, scale: h / S_H, color: s });
  page.drawText("stundello", { x: x + (S_W / S_H) * h + h * .3, y: y + h * .2, size: h * .92, font: f.bold, color: t });
}

/** Der Himmel hinter dem Schild: ein Bild für alle, mit weichem Licht und dem S groß im Anschnitt. */
export const SKY = (w: number, h: number, r: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1=".2" y1="0" x2=".55" y2="1"><stop offset="0" stop-color="#4d9ff4"/><stop offset=".55" stop-color="#3f91ec"/><stop offset="1" stop-color="#2f7ddf"/></linearGradient><radialGradient id="l" cx="1" cy="0" r=".9"><stop offset="0" stop-color="#a9daff" stop-opacity=".62"/><stop offset=".4" stop-color="#7cc3ff" stop-opacity=".26"/><stop offset="1" stop-color="#8accff" stop-opacity="0"/></radialGradient><clipPath id="c"><rect width="${w}" height="${h}" rx="${r}"/></clipPath></defs><g clip-path="url(#c)"><rect width="${w}" height="${h}" fill="url(#g)"/><rect width="${w}" height="${h}" fill="url(#l)"/><g transform="translate(${w * .52} ${h * .5}) scale(${(h * .74) / S_H})" fill="#fff" fill-opacity=".09"><path d="${S_PATH}"/></g></g></svg>`;

async function sky(doc: PDFDocument, w: number, h: number, r: number): Promise<PDFImage> {
  const sharp = (await import("sharp")).default, k = 4.2;
  return doc.embedPng(await sharp(Buffer.from(SKY(Math.round(w * k), Math.round(h * k), r * k))).png({ compressionLevel: 9 }).toBuffer());
}

export async function signsPdf(o: { company: string; site: string; rooms: { name: string; code: string }[]; size: SignSize }): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`Raum-Schilder ${o.site}`); doc.setCreator("Stundello");
  const f: Fonts = { bold: await doc.embedFont(Buffer.from(FETT, "base64"), { subset: true }), text: await doc.embedFont(Buffer.from(MITTEL, "base64"), { subset: true }), extra: await doc.embedFont(Buffer.from(EXTRA, "base64"), { subset: true }) };
  const hoch = o.size === "schild", rows = hoch ? 2 : 4, per = rows * 2, cw = W / 2, ch = H / rows;
  const rand = 4.5 * MM, bw = cw - 2 * rand, bh = ch - 2 * rand, bild = hoch ? await sky(doc, bw, bh, 7.5 * MM) : null;
  const site = safe(o.site);
  let page!: PDFPage;
  o.rooms.forEach((r, i) => {
    if (i % per === 0) {
      page = doc.addPage([W, H]);
      const cut = { thickness: .4, color: rgb(.82, .83, .85), dashArray: [3, 4] };
      page.drawLine({ start: { x: cw, y: 0 }, end: { x: cw, y: H }, ...cut });
      for (let k = 1; k < rows; k++) page.drawLine({ start: { x: 0, y: k * ch }, end: { x: W, y: k * ch }, ...cut });
    }
    const n = i % per, x = (n % 2) * cw, top = H - Math.floor(n / 2) * ch, room = safe(r.name) || "Raum";
    if (bild) {
      const bx = x + rand, by = top - rand, p = 8 * MM, w = bw - 2 * p, tx = bx + p;
      page.drawImage(bild, { x: bx, y: by - bh, width: bw, height: bh });
      const q = one("Alles sauber?", f.extra, 36, 20, w);
      page.drawText(q.text, { x: tx - 1, y: by - p - 25, size: q.size, font: f.extra, color: WEISS });
      page.drawText("Fehlt etwas oder passt etwas nicht?", { x: tx, y: by - p - 45, size: 11.6, font: f.text, color: WEISS });
      page.drawText("Scann mich, dann kümmern wir uns.", { x: tx, y: by - p - 60, size: 11.6, font: f.text, color: WEISS });
      const card = w, cx = tx, cy = by - p - 76, pad = 7 * MM;
      round(page, cx, cy, card, card, 7 * MM);
      code(page, signUrl(r.code), cx + pad, cy - pad, card - 2 * pad);
      const rf = fat(f, room), t = one(room, rf, 19, 9, w * .98), base = by - bh + p;
      page.drawText(t.text, { x: tx, y: base + 14.5, size: t.size, font: rf, color: WEISS });
      const s = one(site, f.text, 10.5, 7, w - 74);
      page.drawText(s.text, { x: tx, y: base, size: s.size, font: f.text, color: WEISS });
      const bb = 11, len = (S_W / S_H) * bb + bb * .3 + f.bold.widthOfTextAtSize("stundello", bb * .92);
      brand(page, f, bx + bw - p - len, base - 1.5, bb, WEISS, WEISS);
    } else {
      const p = 7 * MM, q = 45 * MM, bottom = top - ch, tx = x + p + q + 6 * MM, w = cw - (tx - x) - p, qy = bottom + (ch + q) / 2;
      code(page, signUrl(r.code), x + p, qy, q);
      const a = one("Alles sauber?", f.extra, 17, 10, w);
      page.drawText(a.text, { x: tx, y: qy - 14, size: a.size, font: f.extra, color: INK });
      ["Etwas fehlt oder", "passt nicht? Scann", "mich kurz."].forEach((l, k) => page.drawText(l, { x: tx, y: qy - 31 - k * 11.5, size: 9, font: f.text, color: SOFT }));
      const rf = fat(f, room), t = one(room, rf, 11.5, 6.5, w), base = qy - q;
      page.drawText(t.text, { x: tx, y: base + 27, size: t.size, font: rf, color: INK });
      brand(page, f, tx, base, 9.5);
    }
  });
  return doc.save();
}
