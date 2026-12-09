/**
 * Schlanke PDF-Erzeugung mit pdf-lib — ein ruhiges, textbasiertes Layout
 * (Helvetica, viel Weißraum), passend zur Design-Linie der App.
 * Genutzt für Rechnungen und den Zeiten-Export.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { BRAND } from "./brand";
import { formatDuration, formatEuro, netMs, type Invoice, type Shift } from "./types";

const PAGE_W = 595.28; // A4
const PAGE_H = 841.89;
const MARGIN = 56;
const INK = rgb(0.07, 0.07, 0.07);
const GREY = rgb(0.45, 0.45, 0.45);

type Ctx = {
  doc: PDFDocument;
  page: PDFPage;
  y: number;
  bold: PDFFont;
  regular: PDFFont;
};

async function newDoc(): Promise<Ctx> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([PAGE_W, PAGE_H]);
  return { doc, page, y: PAGE_H - MARGIN, bold, regular };
}

function line(ctx: Ctx, text: string, size: number, font: PDFFont, color = INK, gapAfter = size * 0.55) {
  if (ctx.y < MARGIN + 40) {
    ctx.page = ctx.doc.addPage([PAGE_W, PAGE_H]);
    ctx.y = PAGE_H - MARGIN;
  }
  ctx.page.drawText(text, { x: MARGIN, y: ctx.y - size, size, font, color });
  ctx.y -= size + gapAfter;
}

function rightLine(ctx: Ctx, text: string, size: number, font: PDFFont, color = INK) {
  const w = font.widthOfTextAtSize(text, size);
  ctx.page.drawText(text, { x: PAGE_W - MARGIN - w, y: ctx.y - size, size, font, color });
}

function columns(ctx: Ctx, left: string, right: string, size: number, font: PDFFont, color = INK, gapAfter = size * 0.55) {
  line(ctx, left, size, font, color, 0);
  // y wurde schon verringert — rechte Spalte auf dieselbe Zeile setzen:
  ctx.y += size;
  rightLine(ctx, right, size, font, color);
  ctx.y -= gapAfter;
}

function header(ctx: Ctx) {
  line(ctx, BRAND.name, 17, ctx.bold);
  line(ctx, BRAND.tagline, 10.5, ctx.regular, GREY, 26);
}

async function finish(ctx: Ctx): Promise<Buffer> {
  const bytes = await ctx.doc.save();
  return Buffer.from(bytes);
}

function dateDe(iso: string): string {
  return new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function timeDe(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

/** Rechnungs-PDF. */
export async function invoicePdf(invoice: Invoice, issuerName: string): Promise<Buffer> {
  const ctx = await newDoc();
  header(ctx);
  line(ctx, `Rechnung ${invoice.number}`, 24, ctx.bold, INK, 10);
  line(ctx, `An: ${invoice.client}`, 12, ctx.regular);
  line(ctx, `Leistungszeitraum: ${dateDe(invoice.periodFrom)} – ${dateDe(invoice.periodTo)}`, 12, ctx.regular);
  line(ctx, `Rechnungsdatum: ${dateDe(invoice.createdAt)}`, 12, ctx.regular, INK, 24);

  for (const item of invoice.items) {
    columns(
      ctx,
      item.description,
      formatEuro(item.amount),
      11.5,
      ctx.regular,
    );
    line(ctx, `${item.hours.toLocaleString("de-DE", { maximumFractionDigits: 2 })} Std. × ${formatEuro(item.rate)}`, 10, ctx.regular, GREY, 10);
  }

  ctx.y -= 10;
  columns(ctx, "Netto", formatEuro(invoice.totalNet), 12, ctx.regular, INK, 8);
  columns(ctx, `MwSt. ${invoice.vatRate} %`, formatEuro(invoice.totalVat), 12, ctx.regular, INK, 8);
  columns(ctx, "Gesamtbetrag", formatEuro(invoice.totalGross), 14, ctx.bold, INK, 30);

  line(ctx, `Erstellt mit ${BRAND.name} von ${issuerName}.`, 10, ctx.regular, GREY);
  line(ctx, "Vielen Dank für die Zusammenarbeit.", 10, ctx.regular, GREY);
  return finish(ctx);
}

/** Zeiten-Export als PDF (Liste der Schichten eines Zeitraums). */
export async function shiftsPdf(shifts: Shift[], fromIso: string, toIso: string): Promise<Buffer> {
  const ctx = await newDoc();
  header(ctx);
  line(ctx, "Zeiten-Export", 24, ctx.bold, INK, 10);
  line(ctx, `Zeitraum: ${dateDe(fromIso)} – ${dateDe(toIso)}`, 12, ctx.regular, INK, 22);

  let total = 0;
  for (const s of shifts) {
    const ms = netMs(s);
    total += ms;
    const label = s.label ? ` · ${s.label}` : "";
    columns(ctx, `${dateDe(s.startAt)}${label}`, formatDuration(ms), 11.5, ctx.regular);
    const breaks = s.breaks.length
      ? ` · ${s.breaks.length} Pause${s.breaks.length > 1 ? "n" : ""}`
      : "";
    line(
      ctx,
      `${timeDe(s.startAt)}–${s.endAt ? timeDe(s.endAt) : "…"} Uhr${breaks}${s.startGeo ? " · Standort erfasst" : ""}`,
      10,
      ctx.regular,
      GREY,
      12,
    );
  }
  ctx.y -= 8;
  columns(ctx, "Gesamt (netto)", formatDuration(total), 13, ctx.bold);
  return finish(ctx);
}
