/**
 * Protokoll als Verlauf (Stefan, 15.12.2026): alles, was in der Firma
 * passiert, neueste zuerst, nach Bereich, Person und Wort filterbar.
 * Quellen: die Prüfsummen-Kette (lib/protocol.ts) und das Änderungs-Log
 * (lib/audit.ts). Derselbe Vorgang aus beiden erscheint einmal, mit Siegel.
 */
import { readableSummary } from "@/lib/readable";
import { NextResponse } from "next/server";
import { listAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { listProtocol, shortChecksum, verifyProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";

export type LogArea = "zeiten" | "plan" | "geld" | "team" | "objekte" | "system";
const AREA: [RegExp, LogArea][] = [
  [/^(shift|time|correction|zeiten)/, "zeiten"],
  [/^(schedule|plan|cover|swap|absence|template|autopilot|automation|ai\.plan)/, "plan"],
  [/^(wage|employment|export|expense|payroll|rechnung|lohn|contract|vertrag)/, "geld"],
  [/^(company|member|profile|account|location|game)/, "team"],
  [/^(task|room|site|object|objekt|inspection|device|material|schluessel|document|form|note|report)/, "objekte"],
];
const areaOf = (k: string): LogArea => AREA.find(([r]) => r.test(k))?.[1] || "system";

export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me || me.role !== "lead") return NextResponse.json({ error: "Nur für die Leitung." }, { status: 403 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
  const q = new URL(req.url).searchParams;
  const area = q.get("area") || "", person = (q.get("person") || "").toLowerCase(), word = (q.get("q") || "").trim().toLowerCase(), before = q.get("before") || "";

  const members = await companyMembers(company.id);
  const emails = [company.ownerEmail, ...members.map((m) => m.email)];
  const [chain, entries, audit] = await Promise.all([verifyProtocol(company.id), listProtocol(company.id, 5000), listAudit({ companyId: company.id, emails }, 5000)]);
  const sealed = entries.map((e) => ({ id: e.id, at: e.at, area: areaOf(e.kind === "log" ? e.refType || "" : e.kind), kind: e.kind === "log" ? e.refType || "log" : e.kind, text: readableSummary(e.summary), name: e.actorName || e.actorEmail, email: e.actorEmail, no: e.seq as number | undefined, seal: shortChecksum(e.checksum) as string | undefined }));
  const twin = new Set(sealed.map((e) => `${e.email}|${e.kind}|${Math.round(Date.parse(e.at) / 5000)}`));
  const loose = audit
    .filter((a) => ![-1, 0, 1].some((d) => twin.has(`${a.actorEmail.toLowerCase()}|${a.action}|${Math.round(Date.parse(a.at) / 5000) + d}`)))
    .map((a) => ({ id: a.id, at: a.at, area: areaOf(a.action), kind: a.action as string, text: readableSummary(a.summary), name: a.actorName || a.actorEmail, email: a.actorEmail.toLowerCase(), no: undefined, seal: undefined }));
  const all = [...sealed, ...loose].sort((a, b) => b.at.localeCompare(a.at));
  const counts: Record<string, number> = {};
  const people = new Map<string, { email: string; name: string; n: number }>();
  for (const e of all) {
    counts[e.area] = (counts[e.area] || 0) + 1;
    const p = people.get(e.email) || { email: e.email, name: e.name, n: 0 };
    p.n++;
    people.set(e.email, p);
  }
  const hit = all.filter((e) => (!area || e.area === area) && (!person || e.email === person) && (!word || `${e.text} ${e.name}`.toLowerCase().includes(word)));
  const page = hit.filter((e) => !before || e.at < before).slice(0, 60);
  const last = page[page.length - 1];
  return NextResponse.json({
    // Bei einem Bruch steht dabei, ab welchem Eintrag (Prüfung 31.12.2026, 6.13).
    chain: { valid: chain.valid, count: chain.count, since: chain.since, ...(chain.valid ? {} : { brokenSeq: chain.brokenSeq, brokenAt: entries.find((e) => e.seq === chain.brokenSeq)?.at, broken: chain.broken }) },
    total: hit.length,
    counts,
    people: [...people.values()].sort((a, b) => b.n - a.n).slice(0, 12),
    items: page,
    next: last && hit.some((e) => e.at < last.at) ? last.at : null,
  });
}
