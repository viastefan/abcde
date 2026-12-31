import { shiftsAt } from "@/lib/workdata";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { mergePdfs } from "../templates/doc-pdf";
import { adminCompanyOf, companyMembers } from "@/lib/company";
import { shiftTimeDigest } from "@/lib/approval";
import { withFormer } from "@/lib/former";
import { shiftsPdf } from "@/lib/pdf";
import { berlinDateStr } from "@/lib/planist";
import { PRUEF_NOTICE, protocolScopeForUser, recordDigest, recordProtocol, shortChecksum } from "@/lib/protocol";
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
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const format = params.get("format") === "pdf" ? "pdf" : "csv";
  // Der Server läuft in UTC: ohne Berliner Datum fehlten nach Mitternacht die Schichten von heute.
  const today = berlinDateStr(new Date());
  const from = cleanDate(params.get("from")) || `${today.slice(0, 7)}-01`;
  const to = cleanDate(params.get("to")) || today;
  // Feiner filtern (Stefan, 16.12.2026): Wochentage (1 = Montag), Uhrzeit des Beginns, Objekte.
  const days = new Set((params.get("days") || "").split(",").map(Number).filter((n) => n >= 1 && n <= 7));
  const clock = (v: string | null) => (v && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : "");
  const tFrom = clock(params.get("fromTime")), tTo = clock(params.get("toTime"));
  const places = new Set(params.getAll("site").flatMap((v) => v.split("\n")).map((v) => v.trim().toLowerCase()).filter(Boolean));
  const fits = (s: Shift) => {
    const day = berlinDateStr(new Date(s.startAt));
    if (day < from || day > to) return false;
    if (days.size && !days.has(((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1)) return false;
    if (places.size && !places.has((s.label || "").trim().toLowerCase())) return false;
    if (tFrom || tTo) {
      const at = new Date(s.startAt).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
      const a = tFrom || "00:00", b = tTo || "23:59";
      // „22:00 bis 06:00" geht über Mitternacht.
      if (a <= b ? at < a || at > b : at < a && at > b) return false;
    }
    return true;
  };

  // Leitung: ?who=all (ganzes Team, nur CSV) oder ?who=<E-Mail> (eine Person, CSV/PDF).
  // Nur Personen der eigenen Firma — die Verknüpfung zwischen Admin und Mitarbeit bleibt dicht.
  const who = (params.get("who") || "").trim().toLowerCase();
  let teamCompany = "", chainCompany = "";
  let people: { email: string; name: string }[] = [{ email: user.email.toLowerCase(), name: user.name || user.email }];
  if (who) {
    if (user.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    const me = await findUser(user.email);
    const company = me ? await adminCompanyOf(me) : null;
    if (!me || !company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
    teamCompany = company.id;
    const members = await companyMembers(company.id);
    chainCompany = company.id;
    const team = [{ email: me.email.toLowerCase(), name: me.name || me.email }, ...members.map((m) => ({ email: m.email.toLowerCase(), name: m.name || m.email }))];
    // Zeiten von Ehemaligen muss die Firma weiter vorlegen können (lib/former): bei „alle" sind sie dabei, einzeln über ihre Adresse.
    const everyone = await withFormer(company.id, team);
    if (who === "all") {
      people = everyone;
    } else {
      const one = everyone.find((p) => p.email === who);
      if (!one) return NextResponse.json({ error: "Person gehört nicht zur Firma." }, { status: 403 });
      people = [one];
    }
  }
  const owner = new Map<string, string>();
  const mailOf = new Map<string, string>();
  const shifts: Shift[] = [];
  for (const p of people) {
    for (const s of teamCompany ? await shiftsAt(teamCompany, p.email) : await listJson<Shift>(shiftPrefix(p.email))) {
      if (s.status !== "done") continue;
      if (!fits(s)) continue;
      shifts.push(s);
      owner.set(s.id, p.name);
      mailOf.set(s.id, p.email);
    }
  }
  shifts.sort((a, b) => a.startAt.localeCompare(b.startAt));
  const multi = people.length > 1;
  if (params.get("count") === "1") return NextResponse.json({ count: shifts.length, ms: shifts.reduce((a, s) => a + netMs(s), 0) });

  // Jede Ausgabe steht in der Prüfkette (31.12.2026); ihr Abdruck sagt, welche Schichten in welchem Stand darin waren.
  const me = await findUser(user.email);
  const scope = chainCompany || (me ? await protocolScopeForUser(me) : `solo:${user.email.toLowerCase()}`);
  const entry = await recordProtocol(scope, {
    kind: "export.times", actorEmail: user.email, actorName: user.name, refType: "export", refId: `${from}/${to}`,
    summary: `Zeiten ${from} bis ${to} als ${format.toUpperCase()} geladen · ${multi ? `${new Set(shifts.map((s) => mailOf.get(s.id))).size} Personen` : people[0].name} · ${shifts.length} ${shifts.length === 1 ? "Schicht" : "Schichten"}`,
    digest: recordDigest(shifts.map((s) => ({ id: s.id, sum: shiftTimeDigest(s) }))),
  }).catch(() => null);

  if (format === "pdf") {
    // Ganzes Team: je Person ein eigener Zettel, alle in einer Datei.
    const pdf = multi
      ? await mergePdfs(await Promise.all(people.map((p) => ({ p, own: shifts.filter((s) => mailOf.get(s.id) === p.email) })).filter((x) => x.own.length).map((x) => shiftsPdf(x.own, from, to, { title: `Stundenzettel – ${x.p.name}` }))))
      : await shiftsPdf(shifts, from, to, who ? { title: `Stundenzettel – ${people[0].name}` } : undefined);
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="zeiten-${from}-bis-${to}.pdf"`,
      },
    });
  }

  const rows: string[] = [
    [
      ...(multi ? ["Mitarbeiter"] : []),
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
        ...(multi ? [owner.get(s.id) || ""] : []),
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
  // Der Prüfvermerk steht unter der Tabelle: Wer die Datei einliest, findet die Spaltennamen weiter in der ersten Zeile.
  rows.push("", csvCell(`Prüfvermerk: ${PRUEF_NOTICE}${entry ? ` Prüf-ID: ${shortChecksum(entry.checksum)}` : ""}`));
  const csv = "﻿" + rows.join("\r\n"); // BOM, damit Excel Umlaute richtig zeigt
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="zeiten-${from}-bis-${to}.csv"`,
    },
  });
}
