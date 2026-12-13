import { NextResponse } from "next/server";
import { shiftsPdf } from "@/lib/pdf";
import { currentUser } from "@/lib/session";
import { listJson } from "@/lib/store";
import { breakMsTotal, driveMsTotal, formatDuration, netMs, type Shift } from "@/lib/types";

const shiftPrefix = (email: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`;

function cleanDate(value: string | null): string | undefined {
  if (!value) return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

function csvCell(value: string): string {
  // Formel-Schutz für Excel (Sicherheits-Prüfung, 13.12.2026): Ein Objekt-
  // name wie „=HYPERLINK(…)" würde sonst beim Öffnen ausgeführt.
  const safe = /^[=+\-@\t\r]/.test(value) && !/^-?\d/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Zeiten-Export als CSV oder PDF (?format=csv|pdf&from=YYYY-MM-DD&to=YYYY-MM-DD). */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const format = params.get("format") === "pdf" ? "pdf" : "csv";
  const now = new Date();
  const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const from = cleanDate(params.get("from")) || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  const to = cleanDate(params.get("to")) || localToday;
  const fromMs = new Date(`${from}T00:00:00`).getTime();
  const toMs = new Date(`${to}T23:59:59`).getTime();

  const shifts = (await listJson<Shift>(shiftPrefix(user.email)))
    .filter((s) => s.status === "done")
    .filter((s) => {
      const t = new Date(s.startAt).getTime();
      return t >= fromMs && t <= toMs;
    })
    .sort((a, b) => a.startAt.localeCompare(b.startAt));

  if (format === "pdf") {
    const pdf = await shiftsPdf(shifts, from, to);
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="zeiten-${from}-bis-${to}.pdf"`,
      },
    });
  }

  const rows: string[] = [
    [
      "Datum", "Start", "Ende", "Netto", "Pausen", "Fahrzeit", "Ort/Kunde",
      // Start-Standorte je Schicht (Bündel 11): Start, Stopp und jede
      // Pause mit ihren Koordinaten — nachvollziehbar, wo gestartet wurde.
      "Standort Start", "Standort Stopp", "Standorte Pausen", "Standort-Hinweis", "Notiz",
    ].map(csvCell).join(";"),
  ];
  for (const s of shifts) {
    // breakMsTotal zählt Perioden UND die feste Nachtrag-Dauer (Bündel 10).
    const breakMs = breakMsTotal(s);
    const driveMs = driveMsTotal(s);
    rows.push(
      [
        new Date(s.startAt).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" }),
        new Date(s.startAt).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }),
        s.endAt ? new Date(s.endAt).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }) : "",
        formatDuration(netMs(s)),
        (s.breaks || []).length || s.breakMinutesFixed ? formatDuration(breakMs) : "",
        driveMs ? formatDuration(driveMs) : "",
        `${s.label || ""}${s.lateEntry ? " (Nachtrag)" : ""}`,
        s.startGeo ? `${s.startGeo.lat},${s.startGeo.lng}` : "",
        s.endGeo ? `${s.endGeo.lat},${s.endGeo.lng}` : "",
        (s.breaks || [])
          .filter((b) => b.startGeo)
          .map((b) => `${b.startGeo!.lat},${b.startGeo!.lng}`)
          .join(" · "),
        s.geoFlag ? `${s.geoFlag.distanceM} m von ${s.geoFlag.siteName} (Radius ${s.geoFlag.radiusM} m)` : "",
        s.note || "",
      ]
        .map(csvCell)
        .join(";"),
    );
  }
  const csv = "﻿" + rows.join("\r\n"); // BOM, damit Excel Umlaute richtig zeigt
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="zeiten-${from}-bis-${to}.csv"`,
    },
  });
}
