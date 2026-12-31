/**
 * Schichtprotokoll mit Zertifikat (Stefan, 31.12.2026, 02:39): nach jeder Schicht eine PDF. Oben, was geplant war und was
 * erfasst wurde (Zeit, Pausen, Arbeitszeit), darunter, was Nello geprüft hat (Ort, Plan, Pausen, Material, Aufgaben), unten das
 * Zertifikat mit Prüfzeichen und der Prüfnummer der Datei.
 *
 * Geprüft wird mit festen Regeln (lib/shift-check-report.ts), kein Sprachmodell. Keine Koordinaten, kein Lohn, nichts zu
 * Krankheit oder Unfall: der Bericht lässt das schon weg.
 *
 * Was das Zertifikat sagt: Diese Zeiten wurden zu diesem Zeitpunkt in Stundello erfasst und nach diesen Regeln geprüft, und die
 * Datei ist unverändert (stundello.de/pruefen). Es ist keine amtliche Beglaubigung, deshalb steht das dabei.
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
const PALE = rgb(0.94, 0.965, 1);
const WARN = rgb(0.78, 0.36, 0.1);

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

  // Was Nello geprüft hat
  head("VON NELLO GEPRÜFT");
  put(say.title, 15, bold, report.ok ? INK : WARN, 10);
  if (say.findings.length) bullets(say.findings, WARN);
  if (say.notes.length) bullets(say.notes, BLUE);
  if (say.facts.length) bullets(say.facts, GREY);
  if (!say.findings.length && !say.notes.length && !say.facts.length) bullets(["Plan, Ort und Pausen passen zusammen."], BLUE);

  // Zertifikat
  const lines = [
    ...wrapText("Stundello bestätigt: Diese Zeiten wurden zum genannten Zeitpunkt in Stundello erfasst und von Nello nach festen Regeln geprüft: Plan, Ort, Pausen, Material und Aufgaben.", regular, 10.5, W - 2 * M - 96),
    ...wrapText("Ob diese Datei echt und unverändert ist, zeigt stundello.de/pruefen mit der Nummer unten auf der Seite. Keine amtliche Beglaubigung.", regular, 10.5, W - 2 * M - 96),
  ];
  const boxH = Math.max(96, 46 + lines.length * 14.5);
  room(boxH + 26);
  y -= 22;
  const top = y;
  page.drawRectangle({ x: M, y: top - boxH, width: W - 2 * M, height: boxH, color: PALE });
  // Prüfzeichen: zwei Ringe mit Punkt, wie die Prüfzeile unten, nur groß. Keine Unterschrift, kein Haken.
  const cx = M + 40;
  const cy = top - boxH / 2;
  page.drawCircle({ x: cx, y: cy, size: 24, borderColor: BLUE, borderWidth: 1.6 });
  page.drawCircle({ x: cx, y: cy, size: 18.5, borderColor: BLUE, borderWidth: 0.7 });
  page.drawCircle({ x: cx, y: cy, size: 6, color: BLUE });
  let ty = top - 18;
  page.drawText("Zertifikat", { x: M + 80, y: ty - 13, size: 13, font: bold, color: INK });
  ty -= 13 + 9;
  for (const l of lines) {
    page.drawText(l, { x: M + 80, y: ty - 10.5, size: 10.5, font: regular, color: INK });
    ty -= 14.5;
  }
  y = top - boxH - 12;
  put(`Erstellt am ${new Date().toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" })} um ${time(Date.now())} Uhr`, 9.5, regular, GREY, 0);

  return sealPdf(doc, "schichtprotokoll");
}
