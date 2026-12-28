/**
 * „Alles als eine PDF" (Stefan, 16.12.2026): hinter die Übersicht kommen die
 * Rechnungen im Original und jeder Beleg als eigene Seite, Foto oder PDF. So
 * hat man vor einem Wechsel oder einer Löschung alles in einer Datei.
 */
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import type { Expense } from "./expenses";
import { invoicePdf, pdfSafe } from "./pdf";
import { storedFile } from "./stored-file";
import { formatEuro, type Invoice } from "./types";

const MOST = 80;

export async function withOriginals(overview: Buffer, issuer: string, invoices: Invoice[], expenses: Expense[]): Promise<Buffer> {
  const doc = await PDFDocument.load(overview);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const append = async (bytes: Buffer) => {
    const src = await PDFDocument.load(bytes);
    for (const p of await doc.copyPages(src, src.getPageIndices())) doc.addPage(p);
  };
  for (const i of invoices.slice(0, MOST)) await append(await invoicePdf(i, issuer)).catch(() => undefined);
  for (const e of expenses.filter((x) => x.receiptUrl).slice(0, MOST)) {
    const bytes = await storedFile(e.receiptUrl!);
    const page = doc.addPage([595.28, 841.89]);
    const day = e.date.split("-").reverse().join(".");
    page.drawText(pdfSafe(`Beleg ${day}, ${formatEuro(e.amount)}`), { x: 56, y: 780, size: 16, font: bold });
    page.drawText(pdfSafe([e.merchant, e.siteName, e.note].filter(Boolean).join(", ")).slice(0, 95), { x: 56, y: 760, size: 10, font, color: rgb(0.45, 0.45, 0.45) });
    try {
      if (!bytes) throw new Error("fehlt");
      if (bytes.subarray(0, 4).toString() === "%PDF") { await append(bytes); continue; }
      const img = bytes[0] === 0x89 ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      const s = img.scaleToFit(483, 680);
      page.drawImage(img, { x: 56, y: 740 - s.height, width: s.width, height: s.height });
    } catch {
      page.drawText("Dieser Beleg liess sich nicht einbetten. Das Original liegt in Stundello.", { x: 56, y: 730, size: 11, font });
    }
  }
  return Buffer.from(await doc.save());
}
