/**
 * Archiv ohne Anmeldung, mit Kontonummer und Abrufcode (`lib/archiv.ts`).
 * POST { number, code } → Monate zum Laden; mit { kind, from, to } → die PDF, frisch gebaut. Immer nur das eine Konto.
 */
import { NextResponse } from "next/server";
import { accountPdf } from "@/lib/account-pdf";
import { cleanNumber, openArchiv, saveArchiv, showNumber } from "@/lib/archiv";
import { companyOfUser } from "@/lib/company";
import { berlinDateStr } from "@/lib/planist";
import { clientIp, rateLimitCheck, rateLimitHit, rateLimitOk } from "@/lib/ratelimit";
import { listJson } from "@/lib/store";
import { netMs, type Shift } from "@/lib/types";
import { shiftsAt } from "@/lib/workdata";

export const maxDuration = 60;
const KINDS = new Set(["times", "history", "protocol", "all"]);
const HOUR = 60 * 60_000;
const no = (text: string, status: number) => NextResponse.json({ error: text }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const ip = clientIp(req), number = cleanNumber(body.number);
  const byIp = `archiv:ip:${ip}`, byNumber = `archiv:nr:${number}`;
  if (!(await rateLimitCheck(byIp, 12, HOUR)) || !(await rateLimitCheck(byNumber, 20, HOUR))) return no("Zu viele Versuche. Bitte warte eine Stunde.", 429);
  const hit = await openArchiv(number, body.code);
  if (!hit) {
    await Promise.all([rateLimitHit(byIp, HOUR), rateLimitHit(byNumber, HOUR)]);
    return no("Kontonummer oder Code stimmt nicht, oder der Abruf ist ausgeschaltet.", 403);
  }
  const { archiv, user } = hit;
  const kind = String(body.kind || "");
  if (kind) {
    if (!KINDS.has(kind)) return no("Diese Unterlage gibt es nicht.", 400);
    if (!(await rateLimitOk(`archiv:pdf:${archiv.number}`, 60, HOUR))) return no("Zu viele Abrufe. Bitte warte eine Stunde.", 429);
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
    { number: showNumber(archiv.number), name: user.name || "", company: company?.name || "", months: [...months].map(([month, v]) => ({ month, ...v })).sort((a, b) => b.month.localeCompare(a.month)) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
