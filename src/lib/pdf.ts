/**
 * Schlanke PDF-Erzeugung mit pdf-lib — ein ruhiges, textbasiertes Layout
 * (Helvetica, viel Weißraum), passend zur Design-Linie der App.
 * Genutzt für Rechnungen und den Zeiten-Export.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { BRAND } from "./brand";
import { coordsText } from "./geo";
import type { PayrollRow } from "./payroll";
import { breakMsTotal, driveMsTotal, formatDuration, formatEuro, netMs, type Invoice, type PayrollSettings, type Shift } from "./types";

import { sealPdf } from "./pdf-proof";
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
  if (ctx.y < MARGIN + 40) {
    ctx.page = ctx.doc.addPage([PAGE_W, PAGE_H]);
    ctx.y = PAGE_H - MARGIN;
  }
  // Beide Spalten auf derselben Grundlinie, danach eine volle Zeile weiter.
  ctx.page.drawText(left, { x: MARGIN, y: ctx.y - size, size, font, color });
  rightLine(ctx, right, size, font, color);
  ctx.y -= size + gapAfter;
}

function header(ctx: Ctx) {
  line(ctx, BRAND.name, 17, ctx.bold);
  line(ctx, BRAND.tagline, 10.5, ctx.regular, GREY, 26);
}

async function finish(ctx: Ctx): Promise<Buffer> {
  // Jede PDF bekommt ihre Prüfnummer (pdf-proof.ts).
  return sealPdf(ctx.doc);
}

function dateDe(iso: string): string {
  return new Date(iso).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" });
}

function timeDe(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
}

/** Start-Standort als Berichts-Zeile (Bündel 11): Koordinaten,
    Messgenauigkeit und ein Karten-Link (OpenStreetMap, ohne Schlüssel). */
function stampGeoText(geo: { lat: number; lng: number; accuracy?: number }): string {
  const acc = geo.accuracy ? ` (± ${geo.accuracy} m)` : "";
  return `${coordsText(geo)}${acc} · Karte: openstreetmap.org/?mlat=${geo.lat.toFixed(5)}&mlon=${geo.lng.toFixed(5)}`;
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

/** Einfacher Wortumbruch für PDF-Zeilen (Helvetica, feste Zeichenbreite geschätzt). */
function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if ((current + " " + w).trim().length > maxChars) {
      if (current) lines.push(current);
      current = w;
    } else {
      current = (current + " " + w).trim();
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}

/** Zeiten-Export als PDF (Liste der Schichten eines Zeitraums). */
export async function shiftsPdf(shifts: Shift[], fromIso: string, toIso: string, opts?: { title?: string; account?: string }): Promise<Buffer> {
  const ctx = await newDoc();
  header(ctx);
  line(ctx, pdfSafe(opts?.title || "Zeiten-Export"), 24, ctx.bold, INK, opts?.account ? 6 : 10);
  if (opts?.account) line(ctx, pdfSafe(opts.account), 11, ctx.regular, GREY, 6);
  line(ctx, `Zeitraum: ${dateDe(fromIso)} – ${dateDe(toIso)}`, 12, ctx.regular, INK, 22);

  let total = 0;
  let totalDrive = 0;
  let totalBreak = 0;
  for (const s of shifts) {
    const ms = netMs(s);
    total += ms;
    const drive = driveMsTotal(s);
    totalDrive += drive;
    totalBreak += breakMsTotal(s);
    const label = s.label ? ` · ${s.label}` : "";
    // Nachtrag-Markierung (Bündel 10): im Bericht als „Nachtrag" lesbar.
    const lateText = s.lateEntry ? " · Nachtrag" : "";
    columns(ctx, `${dateDe(s.startAt)}${label}${lateText}`, formatDuration(ms), 11.5, ctx.regular);
    const driveText = drive > 0 ? ` · Fahrzeit ${formatDuration(drive)}` : "";
    line(
      ctx,
      `${timeDe(s.startAt)}–${s.endAt ? timeDe(s.endAt) : "…"} Uhr${driveText}`,
      10,
      ctx.regular,
      GREY,
      4,
    );
    // Start-Standorte je Schicht (Bündel 11): nachvollziehbar, WO
    // ein- und beendet wurde — Koordinaten + Karten-Link.
    if (s.startGeo) {
      line(ctx, `Start-Standort: ${stampGeoText(s.startGeo)}`, 9.5, ctx.regular, GREY, 3);
    }
    if (s.endGeo) {
      line(ctx, `Stopp-Standort: ${stampGeoText(s.endGeo)}`, 9.5, ctx.regular, GREY, 3);
    }
    if (s.startGeo || s.endGeo) ctx.y -= 5;
    // Jede Pause als eigene Zeile — Von–Bis + Dauer, damit sie im
    // Bericht nicht als Nebensatz in der Schicht-Zeile untergeht.
    for (const b of s.breaks || []) {
      const dur = b.endAt ? formatDuration(new Date(b.endAt).getTime() - new Date(b.startAt).getTime()) : "…";
      line(
        ctx,
        `Pause ${timeDe(b.startAt)}–${b.endAt ? timeDe(b.endAt) : "…"} Uhr · ${dur}${b.startGeo ? ` · ${coordsText(b.startGeo)}` : ""}`,
        10,
        ctx.regular,
        GREY,
        3,
      );
    }
    // Feste Pausen-Dauer aus einem Nachtrag (Bündel 10): als Dauer
    // ausgewiesen — ohne erfundene Von–Bis-Zeiten.
    if (s.breakMinutesFixed && s.breakMinutesFixed > 0) {
      line(ctx, `Pause · ${formatDuration(s.breakMinutesFixed * 60000)} (Nachtrag)`, 10, ctx.regular, GREY, 3);
    }
    if ((s.breaks || []).length > 0) ctx.y -= 6;
    // Session-Story: die während der Session festgehaltenen Momente gehören
    // zur Dokumentation dieser Schicht und stehen damit auch im Bericht.
    if (s.story && s.story.length > 0) {
      line(ctx, "Session-Story:", 10, ctx.bold, GREY, 4);
      for (const m of s.story) {
        const text = `${timeDe(m.at)} Uhr: ${m.note || "Foto festgehalten"}${m.photoUrl ? " (Foto liegt bei)" : ""}${m.geo ? ` · ${coordsText(m.geo)}` : ""}`;
        for (const part of wrapText(text, 92)) {
          line(ctx, part, 10, ctx.regular, GREY, 3);
        }
      }
      ctx.y -= 6;
    }
  }
  ctx.y -= 8;
  columns(ctx, "Gesamt Arbeitszeit (netto)", formatDuration(total), 13, ctx.bold);
  if (totalBreak > 0) {
    columns(ctx, "Gesamt Pausenzeit", formatDuration(totalBreak), 13, ctx.bold);
  }
  if (totalDrive > 0) {
    columns(ctx, "Gesamt Fahrzeit", formatDuration(totalDrive), 13, ctx.bold);
  }
  return finish(ctx);
}

/**
 * Session-Bericht als PDF: der fertige Bericht zu EINER Schicht aus ihrer
 * Session-Story — Kopf mit Einsatz-Daten, darunter die Momente als
 * chronologische Dokumentation. Geht an die Gegenseite (Kunde/Objekt).
 * Gleiches ruhiges Layout wie der Zeiten-Export.
 */
export async function storyReportPdf(shift: Shift, userName: string): Promise<Buffer> {
  const ctx = await newDoc();
  header(ctx);
  line(ctx, "Session-Bericht", 24, ctx.bold, INK, 10);
  line(ctx, shift.label || "Schicht", 15, ctx.bold, INK, 8);
  line(ctx, `${dateDe(shift.startAt)} · ${timeDe(shift.startAt)}–${shift.endAt ? timeDe(shift.endAt) : "…"} Uhr`, 12, ctx.regular);
  columns(ctx, "Arbeitszeit (netto)", formatDuration(netMs(shift)), 12, ctx.regular, INK, 6);
  if ((shift.breaks || []).length > 0) {
    // Pausenzeit als eigene Summe + jede Pause als eigene Zeile.
    columns(ctx, "Pausenzeit", formatDuration(breakMsTotal(shift)), 12, ctx.regular, INK, 6);
    for (const b of shift.breaks || []) {
      const dur = b.endAt ? formatDuration(new Date(b.endAt).getTime() - new Date(b.startAt).getTime()) : "…";
      line(ctx, `Pause ${timeDe(b.startAt)}–${b.endAt ? timeDe(b.endAt) : "…"} Uhr · ${dur}`, 11.5, ctx.regular, GREY, 3);
    }
    ctx.y -= 4;
  }
  const drive = driveMsTotal(shift);
  if (drive > 0) {
    columns(ctx, "Fahrzeit", formatDuration(drive), 12, ctx.regular, INK, 6);
  }
  if (shift.geoFlag) {
    line(
      ctx,
      `Standort-Hinweis: ${shift.geoFlag.at === "start" ? "Start" : "Stopp"} ${shift.geoFlag.distanceM} m von „${shift.geoFlag.siteName}" (Radius ${shift.geoFlag.radiusM} m)`,
      11.5,
      ctx.regular,
      INK,
      6,
    );
  }
  line(
    ctx,
    `Start-Standort: ${shift.startGeo ? stampGeoText(shift.startGeo) : "nicht erfasst"}`,
    11.5,
    ctx.regular,
    INK,
    5,
  );
  line(
    ctx,
    `Stopp-Standort: ${shift.endGeo ? stampGeoText(shift.endGeo) : "nicht erfasst"}`,
    11.5,
    ctx.regular,
    INK,
    24,
  );
  if (shift.note) {
    line(ctx, "Notiz", 12, ctx.bold, INK, 5);
    for (const part of wrapText(shift.note, 88)) line(ctx, part, 11.5, ctx.regular, INK, 3);
    ctx.y -= 16;
  }
  if (shift.closeout) {
    const labels = { leicht: "Leicht verschmutzt", normal: "Normal", stark: "Stark verschmutzt" } as const;
    line(ctx, "Abschluss der Schicht", 12, ctx.bold, INK, 5);
    line(ctx, `Zustand: ${labels[shift.closeout.condition]}`, 11.5, ctx.regular, INK, 3);
    if (shift.closeout.note) {
      for (const part of wrapText(shift.closeout.note, 88)) line(ctx, part, 11.5, ctx.regular, INK, 3);
    }
    ctx.y -= 16;
  }

  const moments = [...(shift.story || [])].sort((a, b) => a.at.localeCompare(b.at));
  line(ctx, "Session-Story", 15, ctx.bold, INK, 10);
  if (moments.length === 0) {
    line(ctx, "Keine Momente festgehalten.", 11.5, ctx.regular, GREY, 10);
  }
  for (const m of moments) {
    const head = `${timeDe(m.at)} Uhr${m.photoUrl ? " · Foto" : ""}${m.geo ? ` · ${coordsText(m.geo)}` : ""}`;
    line(ctx, head, 11.5, ctx.bold, INK, 4);
    if (m.note) {
      for (const part of wrapText(m.note, 88)) line(ctx, part, 11.5, ctx.regular, INK, 3);
    }
    ctx.y -= 8;
  }

  // Unterschriften (falls vorhanden): Bild + Klarschrift-Name + Zeitstempel.
  // Mitarbeiter-Unterschrift = der Arbeitsschein der Arbeitskraft (Bündel 8),
  // Kundenunterschrift = die Gegenseite vor Ort.
  if (shift.employeeSignature) {
    await signatureBlock(ctx, "Unterschrift Mitarbeiter", shift.employeeSignature);
  }
  if (shift.signature) {
    await signatureBlock(ctx, "Unterschrift Kunde", shift.signature);
  }

  ctx.y -= 14;
  line(ctx, `Erstellt mit ${BRAND.name} von ${userName}.`, 10, ctx.regular, GREY);
  return finish(ctx);
}

/** Ein Unterschrifts-Block im Bericht: Überschrift, Bild, Name + Zeitstempel. */
async function signatureBlock(
  ctx: Ctx,
  title: string,
  sig: { name: string; imageUrl: string; signedAt: string },
): Promise<void> {
  ctx.y -= 18;
  line(ctx, title, 12, ctx.bold, INK, 6);
  const img = await signatureImage(ctx.doc, sig.imageUrl);
  if (img) {
    const maxW = 220;
    const maxH = 70;
    const scale = Math.min(maxW / img.width, maxH / img.height, 1);
    ctx.page.drawImage(img, { x: MARGIN, y: ctx.y - img.height * scale, width: img.width * scale, height: img.height * scale });
    ctx.y -= img.height * scale + 4;
  }
  line(
    ctx,
    `Unterschrieben von ${sig.name} am ${dateDe(sig.signedAt)} um ${timeDe(sig.signedAt)} Uhr`,
    11.5,
    ctx.regular,
    INK,
    4,
  );
}

/** Unterschrifts-Bild (PNG/JPG als Data-URL oder http-URL) ins PDF einbetten — Fehler bleiben still. */
async function signatureImage(doc: PDFDocument, imageUrl: string) {
  try {
    let bytes: Uint8Array | null = null;
    let isPng = false;
    if (imageUrl.startsWith("data:image/")) {
      const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(imageUrl);
      if (!match) return null;
      bytes = new Uint8Array(Buffer.from(match[2], "base64"));
      isPng = match[1].includes("png");
    } else if (imageUrl.startsWith("http")) {
      const res = await fetch(imageUrl, { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) return null;
      bytes = new Uint8Array(await res.arrayBuffer());
      isPng = (res.headers.get("content-type") || "").includes("png");
    }
    if (!bytes) return null;
    return isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  } catch {
    return null;
  }
}

/**
 * Lohn-Export als lesbare PDF-Übersicht (Bündel 8): je Mitarbeiter die
 * freigegebenen Zeiten des Monats mit Zuschlags-Aufschlüsselung.
 * Ehrlich gekennzeichnet: Export für das Lohnbüro, keine Abrechnung.
 */
export async function payrollPdf(
  rows: PayrollRow[],
  meta: { companyName: string; month: string; settings: PayrollSettings; vermerk?: string },
): Promise<Buffer> {
  const ctx = await newDoc();
  header(ctx);
  line(ctx, "Lohn-Export für das Lohnbüro", 24, ctx.bold, INK, 10);
  line(ctx, `${meta.companyName} · Monat ${meta.month}`, 12, ctx.regular, INK, 6);
  line(
    ctx,
    "Grundlage: freigegebene Zeiten, Pausen und Fahrzeit abgezogen. Keine DATEV-zertifizierte Abrechnung.",
    10.5,
    ctx.regular,
    GREY,
    6,
  );
  if (meta.vermerk) {
    line(ctx, `Prüfvermerk: ${meta.vermerk}`, 10.5, ctx.regular, GREY, 6);
  }
  line(
    ctx,
    `Zuschläge der Firma: Nacht ${meta.settings.nightPct} % (${meta.settings.nightFrom}–${meta.settings.nightTo} Uhr) · Sonntag ${meta.settings.sundayPct} % · Feiertag ${meta.settings.holidayPct} % (Feiertage Bayern, berechnet)`,
    10.5,
    ctx.regular,
    GREY,
    22,
  );

  const hours = (min: number) => `${(min / 60).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Std.`;
  for (const r of rows) {
    line(ctx, r.name, 14, ctx.bold, INK, 4);
    const sub = [
      r.employmentKind || null,
      r.hourlyRate !== undefined ? `${formatEuro(r.hourlyRate)} / Std.` : "kein Stundenlohn hinterlegt",
      `${r.shiftsApproved} freigegebene Schichten`,
      r.shiftsOpen > 0 ? `${r.shiftsOpen} ohne Freigabe (nicht enthalten)` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    line(ctx, sub, 10.5, ctx.regular, GREY, 8);
    columns(ctx, "Arbeitszeit (netto)", hours(r.totalMinutes), 11.5, ctx.regular, INK, 5);
    columns(ctx, "davon Nacht", hours(r.nightMinutes), 11.5, ctx.regular, INK, 5);
    columns(ctx, "davon Sonntag", hours(r.sundayMinutes), 11.5, ctx.regular, INK, 5);
    columns(ctx, "davon Feiertag", hours(r.holidayMinutes), 11.5, ctx.regular, INK, 5);
    columns(ctx, "Pausen (abgezogen)", hours(r.breakMinutes), 11.5, ctx.regular, INK, 5);
    columns(ctx, "Fahrzeit (getrennt)", hours(r.driveMinutes), 11.5, ctx.regular, INK, 5);
    line(
      ctx,
      `Urlaub ${r.vacationDays} Tage · Krank ${r.sickDays} Tage · Sonstige ${r.otherDays} Tage (jeweils genehmigt)`,
      11.5,
      ctx.regular,
      INK,
      5,
    );
    if (r.totalAmount !== undefined) {
      columns(ctx, "Grundlohn (aus hinterlegtem Stundenlohn)", formatEuro(r.baseAmount || 0), 11.5, ctx.regular, INK, 5);
      columns(ctx, "Zuschlag Nacht", formatEuro(r.nightAmount || 0), 11.5, ctx.regular, INK, 5);
      columns(ctx, "Zuschlag Sonntag", formatEuro(r.sundayAmount || 0), 11.5, ctx.regular, INK, 5);
      columns(ctx, "Zuschlag Feiertag", formatEuro(r.holidayAmount || 0), 11.5, ctx.regular, INK, 5);
      columns(ctx, "Summe (vor Lohnbüro-Prüfung)", formatEuro(r.totalAmount), 12.5, ctx.bold, INK, 5);
    }
    ctx.y -= 16;
  }

  line(ctx, `Erstellt mit ${BRAND.name}.`, 10, ctx.regular, GREY);
  return finish(ctx);
}

/** Eine Zeile des Kunden-Berichts: eine Schicht eines Mitglieds am Objekt. */
export type ClientReportRow = {
  memberName: string;
  shift: Shift;
};

/** Ein Kontroll-Eintrag des Kunden-Berichts (Abnahme/Kontrolle am Objekt). */
export type ClientReportInspection = {
  at: string;
  byName: string;
  byRole: "admin" | "client";
  note?: string;
  areas: { label: string; level: string }[];
};

/**
 * Kunden-Bericht als PDF (11.12.2026): Zeiten je Schicht am Objekt,
 * Rundgang-Doku (Story-Momente mit Fotos) und Abnahmen/Kontrollen des
 * Zeitraums — aus den vorhandenen Daten, ohne erfundene Inhalte.
 * Leere Abschnitte werden ehrlich als „Keine Einträge" geführt.
 */
export async function clientReportPdf(input: {
  companyName: string;
  siteName: string;
  siteAddress?: string;
  fromLabel: string;
  toLabel: string;
  rows: ClientReportRow[];
  inspections: ClientReportInspection[];
}): Promise<Buffer> {
  const ctx = await newDoc();
  header(ctx);
  line(ctx, "Bericht für Auftraggeber", 24, ctx.bold, INK, 10);
  line(ctx, `${input.companyName} · Objekt: ${input.siteName}`, 12, ctx.regular, INK, 4);
  if (input.siteAddress) line(ctx, input.siteAddress, 11, ctx.regular, GREY, 4);
  line(ctx, `Zeitraum: ${input.fromLabel} – ${input.toLabel}`, 12, ctx.regular, INK, 22);

  line(ctx, "Einsatzzeiten", 14, ctx.bold, INK, 8);
  if (input.rows.length === 0) {
    line(ctx, "Keine Einträge im Zeitraum.", 11.5, ctx.regular, GREY, 14);
  }
  let totalMs = 0;
  for (const row of input.rows) {
    const s = row.shift;
    totalMs += netMs(s);
    columns(
      ctx,
      `${dateDe(s.startAt)} · ${row.memberName}`,
      `${timeDe(s.startAt)}–${s.endAt ? timeDe(s.endAt) : "…"} Uhr · ${formatDuration(netMs(s))}`,
      11.5,
      ctx.regular,
      INK,
      3,
    );
    if (s.startGeo) line(ctx, `Start-Standort: ${stampGeoText(s.startGeo)}`, 9.5, ctx.regular, GREY, 2);
    if (s.endGeo) line(ctx, `Stopp-Standort: ${stampGeoText(s.endGeo)}`, 9.5, ctx.regular, GREY, 6);
  }
  if (input.rows.length > 0) {
    columns(ctx, "Gesamt", formatDuration(totalMs), 12, ctx.bold, INK, 20);
  }

  // Rundgang-Doku: Story-Momente der Schichten (Foto + Notiz + Zeit).
  const moments = input.rows.flatMap((r) =>
    (r.shift.story || []).map((m) => ({ ...m, memberName: r.memberName })),
  );
  line(ctx, "Rundgang-Dokumentation", 14, ctx.bold, INK, 8);
  if (moments.length === 0) {
    line(ctx, "Keine Einträge im Zeitraum.", 11.5, ctx.regular, GREY, 14);
  }
  let photos = 0;
  for (const m of moments) {
    line(ctx, `${dateDe(m.at)} · ${timeDe(m.at)} Uhr · ${m.memberName}`, 11, ctx.regular, INK, 3);
    if (m.note) {
      for (const l of wrapText(m.note, 88)) line(ctx, l, 11, ctx.regular, GREY, 2);
    }
    if (m.photoUrl && photos < 8) {
      const img = await signatureImage(ctx.doc, m.photoUrl);
      if (img) {
        const scale = Math.min(260 / img.width, 170 / img.height, 1);
        ctx.page.drawImage(img, { x: MARGIN, y: ctx.y - img.height * scale, width: img.width * scale, height: img.height * scale });
        ctx.y -= img.height * scale + 8;
        photos += 1;
      }
    }
    ctx.y -= 4;
  }

  line(ctx, "Kontrollen & Abnahmen", 14, ctx.bold, INK, 8);
  if (input.inspections.length === 0) {
    line(ctx, "Keine Einträge im Zeitraum.", 11.5, ctx.regular, GREY, 14);
  }
  for (const insp of input.inspections) {
    line(
      ctx,
      `${dateDe(insp.at)} · ${timeDe(insp.at)} Uhr · ${insp.byName}${insp.byRole === "client" ? " (Auftraggeber)" : ""}`,
      11.5,
      ctx.regular,
      INK,
      3,
    );
    for (const a of insp.areas) line(ctx, `${a.label}: ${a.level}`, 11, ctx.regular, GREY, 2);
    if (insp.note) {
      for (const l of wrapText(insp.note, 88)) line(ctx, l, 11, ctx.regular, GREY, 2);
    }
    ctx.y -= 4;
  }

  ctx.y -= 10;
  line(ctx, `Erstellt mit ${BRAND.name} von ${input.companyName}.`, 10, ctx.regular, GREY);
  return finish(ctx);
}

/* ── Allgemeiner Listen-Bericht (Downloads im Konto, 13.12.2026) ─────── */

/** Helvetica (WinAnsi) kennt nur Latin-1 + wenige Zeichen — Rest ersetzen. */
export function pdfSafe(text: string): string {
  return text
    .replace(/[→⇒➜]/g, "->")
    .replace(/[←]/g, "<-")
    .replace(/[✓✔]/g, "OK")
    .replace(/[×]/g, "x")
    .replace(/[^\x20-\x7E -ÿ€„“”‚‘’–—…•·]/g, "");
}

export type ListPdfRow = { left: string; right?: string; sub?: string };
export type ListPdfGroup = { heading?: string; rows: ListPdfRow[] };

/** Ruhiger Listen-Bericht: Titel, Konto, Zeitraum, Gruppen mit Zeilen. */
export async function listPdf(input: {
  title: string;
  account: string;
  period?: string;
  intro?: string;
  groups: ListPdfGroup[];
  notice?: string;
}): Promise<Buffer> {
  const ctx = await newDoc();
  header(ctx);
  line(ctx, pdfSafe(input.title), 20, ctx.bold, INK, 8);
  line(ctx, pdfSafe(input.account), 11, ctx.regular, GREY, 4);
  if (input.period) line(ctx, pdfSafe(input.period), 11, ctx.regular, GREY, 4);
  line(ctx, pdfSafe(`Erstellt am ${dateDe(new Date().toISOString())} um ${timeDe(new Date().toISOString())} Uhr`), 10, ctx.regular, GREY, 18);
  if (input.intro) for (const l of wrapLong(pdfSafe(input.intro), 92)) line(ctx, l, 10.5, ctx.regular, INK, 3);
  if (input.intro) ctx.y -= 12;
  for (const g of input.groups) {
    if (g.heading) {
      ctx.y -= 6;
      line(ctx, pdfSafe(g.heading), 13, ctx.bold, INK, 8);
    }
    if (!g.rows.length) line(ctx, "Keine Einträge.", 10.5, ctx.regular, GREY, 8);
    for (const r of g.rows) {
      const left = pdfSafe(r.left);
      const right = r.right ? pdfSafe(r.right) : "";
      const maxLeft = right ? 54 : 92;
      const parts = wrapLong(left, maxLeft);
      parts.forEach((p, i) => {
        if (i === 0 && right) columns(ctx, p, right, 10.5, ctx.bold, INK, 2);
        else line(ctx, p, 10.5, i === 0 ? ctx.bold : ctx.regular, INK, 2);
      });
      if (r.sub) for (const s of wrapLong(pdfSafe(r.sub), 100)) line(ctx, s, 9.5, ctx.regular, GREY, 1.5);
      ctx.y -= 7;
    }
  }
  if (input.notice) {
    ctx.y -= 10;
    for (const l of wrapLong(pdfSafe(input.notice), 100)) line(ctx, l, 9, ctx.regular, GREY, 2);
  }
  return finish(ctx);
}

/** Umbruch ohne Zeilen-Grenze (lange Protokoll-Texte). */
function wrapLong(text: string, maxChars: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    let cur = "";
    for (const w of words) {
      if ((cur + " " + w).trim().length > maxChars && cur) {
        out.push(cur);
        cur = w;
      } else cur = (cur + " " + w).trim();
    }
    if (cur) out.push(cur);
  }
  return out.length ? out : [""];
}
