/**
 * Schichtprotokoll mit Zertifikat (Stefan, 31.12.2026, 02:39): nach jeder Schicht eine PDF. Oben, was geplant war und was
 * erfasst wurde (Zeit, Pausen, Arbeitszeit), darunter, was Nello geprüft hat (Ort, Plan, Pausen, Material, Aufgaben), unten das
 * Zertifikat mit Prüfzeichen und der Prüfnummer der Datei.
 *
 * Geprüft wird mit festen Regeln (lib/shift-check-report.ts), kein Sprachmodell. Keine Koordinaten, kein Lohn, nichts zu
 * Krankheit oder Unfall: der Bericht lässt das schon weg.
 *
 * Was das Zertifikat sagt: Diese Zeiten wurden zu diesem Zeitpunkt in Stundello erfasst und nach diesen Regeln geprüft, und die
 * Datei ist unverändert (stundello.com/pruefen). Es ist keine amtliche Beglaubigung, deshalb steht das dabei.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { BRAND } from "./brand";
import type { Lang } from "./i18n/core";
import { pdfSafe } from "./pdf";
import { sealPdf } from "./pdf-proof";
import { plannedFor, type ShiftReport } from "./shift-check-report";
import { breakMsTotal, formatDuration, netMs, type ScheduleEntry, type Shift } from "./types";

const W = 595.28;
const H = 841.89;
const M = 56;
const INK = rgb(0.07, 0.07, 0.07);
const GREY = rgb(0.45, 0.45, 0.45);
const BLUE = rgb(0.29, 0.61, 0.94);
const LINE = rgb(0.72, 0.72, 0.72);
const FRAME = rgb(0.74, 0.81, 0.92);

export type ProtocolInput = { shift: Shift; report: ShiftReport; person: string; company: string; plan: ScheduleEntry[]; lang?: Lang };

const day = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
const time = (iso: string | number) => new Date(iso).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });

/** Bricht einen Satz so um, dass er in die Breite passt. */
export function wrapText(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  let row = "";
  for (const word of pdfSafe(text).split(/\s+/).filter(Boolean)) {
    const next = row ? `${row} ${word}` : word;
    if (row && font.widthOfTextAtSize(next, size) > width) {
      out.push(row);
      row = word;
    } else row = next;
  }
  if (row) out.push(row);
  return out;
}

/** Dateiname ohne Sonderzeichen: schichtprotokoll-2026-12-31-injoy.pdf */
export function protocolFileName(shift: Pick<Shift, "startAt" | "label">): string {
  const d = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(shift.startAt));
  const place = (shift.label || "schicht").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "schicht";
  return `schichtprotokoll-${d}-${place}.pdf`;
}

export async function shiftProtocolPdf(input: ProtocolInput): Promise<Buffer> {
  const { shift, report, plan } = input;
  const say = report.texts[input.lang || "de"] || report.texts.de;
  const doc = await PDFDocument.create();
  doc.setTitle(pdfSafe(`Schichtprotokoll ${shift.label || ""}`.trim()));
  doc.setCreator(BRAND.name);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const room = (need: number) => {
    if (y - need < M + 30) {
      page = doc.addPage([W, H]);
      y = H - M;
    }
  };
  const put = (text: string, size: number, font: PDFFont, color = INK, gap = size * 0.5, x = M) => {
    room(size + gap);
    page.drawText(pdfSafe(text), { x, y: y - size, size, font, color });
    y -= size + gap;
  };
  const pair = (left: string, right: string) => {
    room(22);
    page.drawText(pdfSafe(left), { x: M, y: y - 11.5, size: 11.5, font: regular, color: GREY });
    const r = pdfSafe(right);
    page.drawText(r, { x: W - M - bold.widthOfTextAtSize(r, 11.5), y: y - 11.5, size: 11.5, font: bold, color: INK });
    y -= 22;
  };
  const head = (text: string) => {
    y -= 12;
    put(text, 9.5, bold, GREY, 9);
  };
  const bullets = (rows: string[], color = INK) => {
    for (const row of rows) {
      const lines = wrapText(row, regular, 11.5, W - 2 * M - 16);
      room(lines.length * 15 + 5);
      page.drawCircle({ x: M + 3, y: y - 7.5, size: 2, color });
      for (const l of lines) {
        page.drawText(l, { x: M + 16, y: y - 11.5, size: 11.5, font: regular, color: INK });
        y -= 15;
      }
      y -= 5;
    }
  };

  // Kopf
  put(BRAND.name, 13, bold, BLUE, 16);
  put("Schichtprotokoll", 26, bold, INK, 8);
  put(shift.label || "Schicht", 15, bold, INK, 6);
  put([day(shift.startAt), input.person, input.company].filter(Boolean).join("  ·  "), 11, regular, GREY, 10);

  // Zeit: geplant gegen erfasst
  head("ZEIT");
  const planned = plannedFor(shift, plan);
  pair("Geplant", planned ? `${time(planned.from)}${planned.to ? ` bis ${time(planned.to)}` : ""} Uhr` : "Nicht geplant");
  pair("Erfasst", `${time(shift.startAt)} bis ${shift.endAt ? time(shift.endAt) : "..."} Uhr`);
  const breaks = shift.breaks || [];
  pair("Pausen", breaks.length ? `${breaks.length} · ${formatDuration(breakMsTotal(shift))}` : "Keine");
  pair("Arbeitszeit", formatDuration(netMs(shift)));

  // Was Nello geprüft hat. Ruhig gesetzt (Stefan, 31.12.2026, 05:20: „dezenter, nicht so negativ"): dieselben Tatsachen, aber als
  // Hinweise in Schriftfarbe mit grauen Punkten statt als orange „Auffälligkeiten".
  head("VON NELLO GEPRÜFT");
  const hints = say.findings.length;
  put(hints ? (hints === 1 ? "1 Hinweis" : `${hints} Hinweise`) : say.title, 13, bold, INK, 9);
  if (say.findings.length) bullets(say.findings, GREY);
  if (say.notes.length) bullets(say.notes, GREY);
  if (say.facts.length) bullets(say.facts, LINE);
  if (!say.findings.length && !say.notes.length && !say.facts.length) bullets(["Plan, Ort und Pausen passen zusammen."], GREY);

  // Zertifikat: klein und leise, gesetzt wie eine Urkunde (Stefan, 31.12.2026, 05:20: „echter, wie ein richtiges Zertifikat, aber
  // dezenter, viel kleiner, mit geprüft"). Feiner Doppelrahmen, kleines Siegel mit „GEPRÜFT", darunter wer wann ausgestellt hat.
  const made = `${new Date().toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" })}, ${time(Date.now())} Uhr`;
  const textX = M + 58;
  const textW = W - 2 * M - 58 - 14;
  const body = wrapText(
    `Hiermit wird bestätigt, dass die oben genannten Zeiten am ${day(shift.startAt).replace(/^[^,]+, /, "")} in Stundello erfasst und nach festen Regeln geprüft wurden: Plan, Ort, Pausen, Material und Aufgaben.`,
    regular, 8.5, textW,
  );
  const small = wrapText("Echtheit dieser Datei: stundello.com/pruefen mit der Prüfnummer unten auf der Seite. Keine amtliche Beglaubigung.", regular, 7.5, textW);
  const boxH = 14 + 9 + 13 + body.length * 11.5 + 3 + small.length * 10 + 8 + 10 + 12;
  room(boxH + 20);
  y -= 20;
  const top = y;
  page.drawRectangle({ x: M, y: top - boxH, width: W - 2 * M, height: boxH, borderColor: FRAME, borderWidth: 0.7 });
  page.drawRectangle({ x: M + 2.6, y: top - boxH + 2.6, width: W - 2 * M - 5.2, height: boxH - 5.2, borderColor: FRAME, borderWidth: 0.3 });
  // Siegel: zwei feine Ringe, dazwischen ein Kranz aus kurzen Strichen, in der Mitte das Wort. Kein Haken, keine Unterschrift.
  const cx = M + 31;
  const cy = top - boxH / 2;
  page.drawCircle({ x: cx, y: cy, size: 18, borderColor: BLUE, borderWidth: 0.8 });
  page.drawCircle({ x: cx, y: cy, size: 13.4, borderColor: BLUE, borderWidth: 0.35 });
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    page.drawLine({ start: { x: cx + Math.cos(a) * 14.4, y: cy + Math.sin(a) * 14.4 }, end: { x: cx + Math.cos(a) * 17, y: cy + Math.sin(a) * 17 }, thickness: 0.35, color: BLUE });
  }
  const word = "GEPRÜFT";
  const ww = bold.widthOfTextAtSize(word, 4.6);
  page.drawText(word, { x: cx - ww / 2, y: cy - 1.7, size: 4.6, font: bold, color: BLUE });
  page.drawLine({ start: { x: cx - 8, y: cy + 4.4 }, end: { x: cx + 8, y: cy + 4.4 }, thickness: 0.3, color: BLUE });
  page.drawLine({ start: { x: cx - 8, y: cy - 4.2 }, end: { x: cx + 8, y: cy - 4.2 }, thickness: 0.3, color: BLUE });
  let ty = top - 14;
  page.drawText("Z E R T I F I K A T", { x: textX, y: ty - 6.5, size: 6.5, font: bold, color: BLUE });
  ty -= 6.5 + 5;
  page.drawText("Geprüfte Zeiterfassung", { x: textX, y: ty - 10.5, size: 10.5, font: bold, color: INK });
  ty -= 10.5 + 6;
  for (const l of body) {
    page.drawText(l, { x: textX, y: ty - 8.5, size: 8.5, font: regular, color: INK });
    ty -= 11.5;
  }
  ty -= 3;
  for (const l of small) {
    page.drawText(l, { x: textX, y: ty - 7.5, size: 7.5, font: regular, color: GREY });
    ty -= 10;
  }
  // Ausgestellt: eine feine Linie, darunter wer und wann, wie die Unterschriftszeile einer Urkunde.
  ty -= 8;
  page.drawLine({ start: { x: textX, y: ty }, end: { x: textX + 150, y: ty }, thickness: 0.35, color: FRAME });
  page.drawText(pdfSafe(`Ausgestellt von ${BRAND.name} am ${made}`), { x: textX, y: ty - 9, size: 7, font: regular, color: GREY });
  y = top - boxH - 10;

  return sealPdf(doc, "schichtprotokoll");
}
