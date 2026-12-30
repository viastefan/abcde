/**
 * Archiv ohne Anmeldung, mit Kontonummer und Abrufcode (`lib/archiv.ts`).
 * POST { number, code } → Monate zum Laden; mit { kind, from, to } → die PDF, frisch gebaut. Immer nur das eine Konto.
 *
 * Zweiter Weg mit Code per E-Mail (auch für die Nachweise):
 *   { action: "code", number }          immer dieselbe Antwort, der Versand läuft erst danach
 *   { action: "pruefen", number, code } → { ticket } (6 Ziffern aus der Mail oder 12 Zeichen vom Support)
 *   { ticket }                          Monate und Nachweise; mit { kind } oder { nachweis: id } → PDF
 * Grenzen zählen je Anschluss und je eingegebener Nummer, ob es sie gibt oder nicht. `reason` wählt den Text auf der Seite.
 */
import { after, NextResponse } from "next/server";
import { accountPdf } from "@/lib/account-pdf";
import { verlangteUnterlagen } from "@/lib/anstellung";
import { cleanNumber, openArchiv, openTicket, pruefeArchivCode, saveArchiv, sendeArchivCode, showNumber } from "@/lib/archiv";
import { recordAudit } from "@/lib/audit";
import { companyOfUser } from "@/lib/company";
import { nachweiseVon, nachweisPdf } from "@/lib/nachweise";
import { berlinDateStr } from "@/lib/planist";
import { clientIp, rateLimitCheck, rateLimitHit, rateLimitOk } from "@/lib/ratelimit";
import { listJson } from "@/lib/store";
import { netMs, type Shift } from "@/lib/types";
import { shiftsAt } from "@/lib/workdata";

export const maxDuration = 60;
const KINDS = new Set(["times", "history", "protocol", "all"]);
const HOUR = 60 * 60_000, QUARTER = 15 * 60_000, DAY = 24 * HOUR;
const HEAD = { "Cache-Control": "no-store" };
const no = (text: string, status: number, reason?: string) => NextResponse.json({ error: text, reason }, { status, headers: HEAD });
const LIMIT = () => no("Zu viele Versuche. Bitte warte ein wenig.", 429, "limit");

/** Alle Zähler der Reihe nach; der erste volle bricht ab. */
async function within(rules: [string, number, number][]) {
  for (const [key, max, ms] of rules) if (!(await rateLimitOk(key, max, ms))) return false;
  return true;
}
const later = (job: () => Promise<unknown>) => {
  const run = () => job().catch((e) => console.error("[archiv] Code-Versand fehlgeschlagen", e));
  try { after(run); } catch { void run(); }
};

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const ip = clientIp(req), number = cleanNumber(body.number);

  if (body.action === "code") {
    if (number.length !== 9) return no("Die Kontonummer hat 9 Ziffern.", 400, "format");
    if (!(await within([[`archiv:send-ip:${ip}`, 10, HOUR], [`archiv:send:${number}`, 3, QUARTER], [`archiv:send-day:${number}`, 8, DAY]]))) return LIMIT();
    later(() => sendeArchivCode(number));
    return NextResponse.json({ ok: true }, { headers: HEAD });
  }
  if (body.action === "pruefen") {
    if (number.length !== 9) return no("Die Kontonummer hat 9 Ziffern.", 400, "format");
    if (!(await within([[`archiv:try-ip:${ip}`, 20, QUARTER], [`archiv:try:${number}`, 8, QUARTER], [`archiv:try-day:${number}`, 30, DAY]]))) return LIMIT();
    const hit = await pruefeArchivCode(number, body.code, req);
    if (!hit) return no("Der Code stimmt nicht oder ist abgelaufen.", 403, "code");
    await recordAudit({ actorEmail: hit.email, actorName: hit.email, targetEmail: hit.email, action: "archive.access", summary: hit.support ? "Archiv mit Support-Code geöffnet" : "Archiv mit Code per E-Mail geöffnet" }).catch(() => undefined);
    return NextResponse.json({ ticket: hit.ticket }, { headers: HEAD });
  }

  let archiv, user, mitNachweisen = false;
  if (body.ticket) {
    if (!(await within([[`archiv:ticket-ip:${ip}`, 120, HOUR]]))) return LIMIT();
    const hit = await openTicket(body.ticket);
    if (!hit) return no("Die Zeit ist um. Bitte fordere einen neuen Code an.", 403, "session");
    ({ archiv, user } = hit);
    mitNachweisen = true;
  } else {
    const byIp = `archiv:ip:${ip}`, byNumber = `archiv:nr:${number}`;
    if (!(await rateLimitCheck(byIp, 12, HOUR)) || !(await rateLimitCheck(byNumber, 20, HOUR))) return LIMIT();
    const hit = await openArchiv(number, body.code);
    if (!hit) {
      await Promise.all([rateLimitHit(byIp, HOUR), rateLimitHit(byNumber, HOUR)]);
      return no("Kontonummer oder Code stimmt nicht, oder der Abruf ist ausgeschaltet.", 403, "abruf");
    }
    ({ archiv, user } = hit);
  }
  const kind = String(body.kind || ""), nachweis = String(body.nachweis || "");
  if (kind || nachweis) {
    if (nachweis && !mitNachweisen) return no("Nachweise öffnen sich nur mit dem Code per E-Mail.", 403, "session");
    if (kind && !KINDS.has(kind)) return no("Diese Unterlage gibt es nicht.", 400);
    if (!(await rateLimitOk(`archiv:pdf:${archiv.number}`, 60, HOUR))) return LIMIT();
    if (nachweis) {
      const pdf = await nachweisPdf(user, nachweis);
      if (!pdf) return no("Diese Unterlage gibt es nicht.", 404);
      return new NextResponse(new Uint8Array(pdf.data), { headers: { ...HEAD, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${pdf.name}"`, "X-Content-Type-Options": "nosniff" } });
    }
    const q = new URLSearchParams({ kind });
    for (const k of ["from", "to"] as const) if (/^\d{4}-\d{2}-\d{2}$/.test(String(body[k] || ""))) q.set(k, body[k]);
    return accountPdf(user, q);
  }
  const company = await companyOfUser(user);
  const email = user.email.toLowerCase();
  const all = (company ? await shiftsAt(company.id, email) : await listJson<Shift>(`tmax/shifts/${encodeURIComponent(email)}/`)).filter((s) => s.status === "done");
  const months = new Map<string, { count: number; ms: number }>();
  for (const s of all) {
    const m = berlinDateStr(new Date(s.startAt)).slice(0, 7), at = months.get(m) || { count: 0, ms: 0 };
    months.set(m, { count: at.count + 1, ms: at.ms + netMs(s) });
  }
  await saveArchiv({ ...archiv, lastAt: new Date().toISOString(), opens: (archiv.opens || 0) + 1 });
  return NextResponse.json(
    {
      number: showNumber(archiv.number), name: user.name || "", company: company?.name || "", months: [...months].map(([month, v]) => ({ month, ...v })).sort((a, b) => b.month.localeCompare(a.month)),
      ...(mitNachweisen ? { nachweise: await nachweiseVon(user), verlangt: company ? await verlangteUnterlagen(user, company.id) : [] } : {}),
    },
    { headers: HEAD },
  );
}
