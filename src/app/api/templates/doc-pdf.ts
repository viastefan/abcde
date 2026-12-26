/**
 * Text-Dokument als PDF (13.12.2026): Verträge, Angebote und Lohnzettel.
 * Ruhiges Layout wie lib/pdf.ts (Helvetica, A4, viel Weißraum), aber mit
 * echtem Umbruch nach Breite, Absätzen und fetten Überschriften
 * („§ 3 Vergütung", „4. Preis"). Kein Modell, nur pdf-lib.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { BRAND } from "@/lib/brand";
import { sealPdf } from "@/lib/pdf-proof";

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 62;
const WIDTH = PAGE_W - MARGIN * 2;
const INK = rgb(0.07, 0.07, 0.07);
const GREY = rgb(0.45, 0.45, 0.45);

/** Helvetica (WinAnsi) kennt nur Latin-1 und wenige Zeichen. */
export function pdfSafe(text: string): string {
  return text
    .replace(/\t/g, "    ")
    .replace(/[→⇒➜]/g, "->")
    .replace(/[←]/g, "<-")
    .replace(/[✓✔]/g, "OK")
    .replace(/[×]/g, "x")
    .replace(/[^\x20-\x7E -ÿ€„“”‚‘’–—…•·]/g, "");
}

type Ctx = { doc: PDFDocument; page: PDFPage; y: number; bold: PDFFont; regular: PDFFont };

function ensure(ctx: Ctx, need: number) {
  if (ctx.y - need < MARGIN) {
    ctx.page = ctx.doc.addPage([PAGE_W, PAGE_H]);
    ctx.y = PAGE_H - MARGIN;
  }
}

function wrap(text: string, font: PDFFont, size: number, max = WIDTH): string[] {
  const words = text.split(/ +/);
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) > max && cur) {
      out.push(cur);
      cur = w;
    } else cur = next;
  }
  out.push(cur);
  return out;
}

function draw(ctx: Ctx, text: string, size: number, font: PDFFont, color = INK, lead = 1.45) {
  for (const l of wrap(text, font, size)) {
    ensure(ctx, size * lead);
    ctx.page.drawText(l, { x: MARGIN, y: ctx.y - size, size, font, color });
    ctx.y -= size * lead;
  }
}

function drawRow(ctx: Ctx, left: string, right: string, size: number, font: PDFFont, color = INK) {
  ensure(ctx, size * 1.6);
  const rw = font.widthOfTextAtSize(right, size);
  const leftLines = wrap(left, font, size, WIDTH - rw - 24);
  ctx.page.drawText(right, { x: PAGE_W - MARGIN - rw, y: ctx.y - size, size, font, color });
  for (const l of leftLines) {
    ensure(ctx, size * 1.5);
    ctx.page.drawText(l, { x: MARGIN, y: ctx.y - size, size, font, color });
    ctx.y -= size * 1.5;
  }
  ctx.y -= size * 0.25;
}

const isHeading = (l: string) => l.length < 80 && (/^§\s*\d+/.test(l) || /^\d{1,2}\.\s+\S/.test(l));

export type DocRow = { left: string; right: string; strong?: boolean };

/**
 * Ein Dokument: Kopf (Absender), Titel, optional Zeilen mit Werten,
 * dann Fließtext. Leerzeilen trennen Absätze.
 */
export async function textDocPdf(input: {
  title: string;
  /** Absender oben (Firmenname), sonst der Produktname. */
  issuer?: string;
  subtitle?: string;
  rows?: DocRow[];
  text?: string;
  footnote?: string;
  /** Unterschriften nebeneinander: Bild, Name, Zeit. Ohne Bild bleibt die Linie leer. */
  signatures?: { label: string; name?: string; at?: string; image?: string }[];
}): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const ctx: Ctx = { doc, page: doc.addPage([PAGE_W, PAGE_H]), y: PAGE_H - MARGIN, bold, regular };

  draw(ctx, pdfSafe(input.issuer || BRAND.name), 11, bold, GREY);
  ctx.y -= 18;
  draw(ctx, pdfSafe(input.title), 20, bold, INK, 1.3);
  if (input.subtitle) {
    ctx.y -= 2;
    draw(ctx, pdfSafe(input.subtitle), 11, regular, GREY);
  }
  ctx.y -= 16;

  if (input.rows?.length) {
    for (const r of input.rows) drawRow(ctx, pdfSafe(r.left), pdfSafe(r.right), r.strong ? 12.5 : 11, r.strong ? bold : regular);
    ctx.y -= 12;
  }

  if (input.text) {
    const lines = input.text.replace(/\r\n?/g, "\n").split("\n").map(pdfSafe);
    for (const raw of lines) {
      const l = raw.trimEnd();
      if (!l.trim()) {
        ctx.y -= 7;
        continue;
      }
      if (isHeading(l.trim())) {
        ctx.y -= 5;
        ensure(ctx, 40); // Überschrift nie allein am Seitenende
        draw(ctx, l.trim(), 11.5, bold, INK);
      } else {
        draw(ctx, l, 10.5, regular, INK);
      }
    }
  }

  if (input.signatures?.length) {
    ensure(ctx, 150);
    ctx.y -= 96;
    const gap = 28;
    const w = (WIDTH - gap * (input.signatures.length - 1)) / input.signatures.length;
    for (const [i, s] of input.signatures.entries()) {
      const x = MARGIN + i * (w + gap);
      if (s.image) {
        const img = await doc.embedPng(Buffer.from(s.image.split(",")[1], "base64")).catch(() => null);
        if (img) {
          const k = Math.min((w - 8) / img.width, 66 / img.height);
          ctx.page.drawImage(img, { x: x + 4, y: ctx.y + 4, width: img.width * k, height: img.height * k });
        }
      }
      ctx.page.drawLine({ start: { x, y: ctx.y }, end: { x: x + w, y: ctx.y }, thickness: 0.8, color: GREY });
      const when = s.at ? new Date(s.at).toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "long", timeStyle: "short" }) : "";
      wrap(pdfSafe(s.name && s.name !== s.label ? `${s.name}, ${s.label}` : s.label), bold, 10, w).slice(0, 2).forEach((l, n) => ctx.page.drawText(l, { x, y: ctx.y - 14 - n * 13, size: 10, font: bold, color: INK }));
      if (when) ctx.page.drawText(pdfSafe(when), { x, y: ctx.y - 42, size: 9, font: regular, color: GREY });
    }
    ctx.y -= 48;
  }

  if (input.footnote) {
    ctx.y -= 18;
    draw(ctx, pdfSafe(input.footnote), 9, regular, GREY, 1.4);
  }

  const pages = doc.getPages();
  if (pages.length > 1) {
    pages.forEach((p, i) => {
      const t = `Seite ${i + 1} von ${pages.length}`;
      p.drawText(t, { x: PAGE_W - MARGIN - regular.widthOfTextAtSize(t, 8.5), y: MARGIN / 2, size: 8.5, font: regular, color: GREY });
    });
  }
  return sealPdf(doc);
}

/** Mehrere Dokumente zu einem PDF zusammenfügen (z. B. alle Lohnzettel). */
export async function mergePdfs(parts: Buffer[]): Promise<Buffer> {
  const out = await PDFDocument.create();
  for (const part of parts) {
    const src = await PDFDocument.load(part);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  }
  return Buffer.from(await out.save());
}

export function pdfResponse(bytes: Buffer, filename: string) {
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
