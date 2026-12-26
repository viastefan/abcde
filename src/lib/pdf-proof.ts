/**
 * Prüfnummer auf jeder PDF (Stefan, 26.12.2026): Jede PDF aus Stundello trägt unten eine Nummer. Auf
 * stundello.de/pruefen lässt sich damit nachsehen, ob das Dokument aus Stundello stammt und ob die Datei seit dem
 * Erzeugen unverändert ist (Vergleich des SHA-256 der Datei).
 *
 * Was das ist und was nicht: ein Echtheits-Nachweis der DATEI. Stundello bestätigt, dass genau diese Datei zu
 * diesem Zeitpunkt hier erzeugt wurde. Es ist keine Beglaubigung und keine Aussage, dass der Inhalt stimmt
 * (die Zeiten trägt die Firma ein). Deshalb steht nirgends „beglaubigt" und es gibt keine nachgemachte Unterschrift.
 *
 * Gespeichert wird je Nummer nur: Hash, Zeitpunkt, Seitenzahl, Art. Kein Name, kein Inhalt.
 */
import { createHash, randomInt } from "crypto";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { getJson, putJson } from "./store";

export type PdfProof = { code: string; sha256: string; at: string; pages: number; kind: string };

const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // ohne 0, O, 1, I
const path = (code: string) => `tmax/pdf-proofs/${code}.json`;

export function cleanProofCode(raw: string): string {
  return raw.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 12);
}
export function showProofCode(code: string): string {
  return code.replace(/(.{4})(?=.)/g, "$1-");
}

/** Schreibt die Prüfzeile auf jede Seite, speichert die Datei und merkt sich ihren Hash. Schlägt das Merken fehl, kommt die PDF trotzdem. */
export async function sealPdf(doc: PDFDocument, kind = "dokument"): Promise<Buffer> {
  let code = "";
  for (let i = 0; i < 12; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  try {
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const grey = rgb(0.42, 0.45, 0.5);
    const blue = rgb(0.365, 0.478, 0.596);
    for (const page of doc.getPages()) {
      const { width } = page.getSize();
      const y = 22;
      // Siegel: ein Ring mit Punkt im Markenton, daneben die Zeile. Kein Stempel, keine Unterschrift.
      page.drawCircle({ x: 56 + 5, y: y + 3, size: 5, borderColor: blue, borderWidth: 1.2 });
      page.drawCircle({ x: 56 + 5, y: y + 3, size: 1.8, color: blue });
      const left = "Erzeugt mit Stundello · Echtheit der Datei prüfen: stundello.de/pruefen";
      page.drawText(left, { x: 56 + 16, y, size: 7.5, font, color: grey });
      const right = "Nr. " + showProofCode(code);
      page.drawText(right, { x: width - 56 - bold.widthOfTextAtSize(right, 7.5), y, size: 7.5, font: bold, color: grey });
    }
  } catch {
    /* Ohne Prüfzeile ist die PDF immer noch richtig. */
  }
  const bytes = Buffer.from(await doc.save());
  try {
    const rec: PdfProof = { code, sha256: createHash("sha256").update(bytes).digest("hex"), at: new Date().toISOString(), pages: doc.getPageCount(), kind };
    await putJson(path(code), rec);
  } catch {
    /* Speicher nicht erreichbar: die PDF geht trotzdem raus, die Nummer ist dann unbekannt. */
  }
  return bytes;
}

export async function findProof(raw: string): Promise<PdfProof | null> {
  const code = cleanProofCode(raw);
  if (code.length !== 12) return null;
  return (await getJson<PdfProof>(path(code))) || null;
}
