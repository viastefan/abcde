/**
 * Plan verteilen (Stefan, 13.12.2026) — siehe lib/plan-release.ts.
 *
 *  GET  — Admin: alle Verteilungen mit Zusagen/Wünschen/offenen Plätzen.
 *         Mitglied: die Verteilungen, die es betreffen (eigene Einsätze
 *         + offene Plätze zum Eintragen).
 *  POST — Admin:    send · suggest (Plus) · decide
 *         Mitglied: respond (zusagen · aenderung · eintragen)
 */
import { NextResponse } from "next/server";
import { companyFor } from "@/lib/assignment";
import { leadsCompany } from "@/lib/company";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { createRelease, decide, getRelease, listReleases, releaseForPerson, respond, suggest } from "@/lib/plan-release";
import { recordProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { TARIFE, tarifIdOf } from "@/lib/tarif";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

async function load() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyFor(me);
  if (!company) return { error: NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 }) };
  const isAdmin = leadsCompany(me, company);
  const isClient = !isAdmin && (me.memberRole || "worker") === "client";
  return { me, company, isAdmin, isClient };
}

export async function GET() {
  const l = await load();
  if ("error" in l) return l.error;
  const { me, company, isAdmin, isClient } = l;
  if (isClient) return NextResponse.json({ releases: [] });
  const all = await listReleases(company.id);
  if (isAdmin) {
    return NextResponse.json({ isAdmin: true, plus: tarifIdOf(company) !== "free", releases: all.slice(0, 12) });
  }
  const email = me.email.toLowerCase();
  const today = new Date().toISOString().slice(0, 10);
  const mine = [];
  for (const r of all) {
    if (r.to < today) continue;
    const involved = r.people.some((p) => p.email === email) || r.openSlots.some((s) => !s.takenBy);
    if (!involved) continue;
    mine.push(await releaseForPerson(r, email));
  }
  return NextResponse.json({ isAdmin: false, releases: mine.slice(0, 6) });
}

export async function POST(req: Request) {
  const l = await load();
  if ("error" in l) return l.error;
  const { me, company, isAdmin, isClient } = l;
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const audit = (summary: string, action: "plan.release" | "plan.release.respond" | "plan.release.decide") =>
    recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: me.email, action, summary }).catch(() => undefined);

  if (action === "respond") {
    if (isClient) return NextResponse.json({ error: "Nicht erlaubt." }, { status: 403 });
    const kind = String(body.kind || "");
    const result = await respond({
      company,
      releaseId: String(body.id || ""),
      email: me.email,
      name: me.name,
      action: body.do === "eintragen" ? "eintragen" : body.do === "aenderung" ? "aenderung" : "zusagen",
      entryId: typeof body.entryId === "string" ? body.entryId : undefined,
      kind: kind === "andere-zeit" || kind === "sonstiges" || kind === "kann-nicht" ? kind : undefined,
      note: typeof body.note === "string" ? body.note : undefined,
      startTime: typeof body.startTime === "string" ? body.startTime : undefined,
      endTime: typeof body.endTime === "string" ? body.endTime : undefined,
      slotId: typeof body.slotId === "string" ? body.slotId : undefined,
    });
    if ("error" in result) return NextResponse.json(result, { status: 400 });
    await audit(`Plan-Antwort (${String(body.do || "zusagen")}): ${result.message}`, "plan.release.respond");
    return NextResponse.json(result);
  }

  if (!isAdmin) return NextResponse.json({ error: "Nur der Admin kann Pläne verteilen." }, { status: 403 });

  if (action === "send") {
    const from = String(body.from || "");
    const to = String(body.to || "");
    if (!DATE.test(from) || !DATE.test(to) || from > to) {
      return NextResponse.json({ error: "Bitte einen gültigen Zeitraum wählen." }, { status: 400 });
    }
    const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
    if (days > 31) return NextResponse.json({ error: "Höchstens einen Monat auf einmal." }, { status: 400 });
    const rel = await createRelease({
      company,
      from,
      to,
      message: typeof body.message === "string" ? body.message : undefined,
      mail: body.mail === true,
      sentBy: me.email,
      sentByName: me.name.split(" ")[0],
    });
    if ("error" in rel) return NextResponse.json(rel, { status: 400 });
    const summary = `Plan ${from} bis ${to} an ${rel.people.length} ${rel.people.length === 1 ? "Person" : "Personen"} verteilt${rel.openSlots.length ? `, ${rel.openSlots.length} offene Plätze` : ""}`;
    await audit(summary, "plan.release");
    await recordProtocol(company.id, { kind: "plan.release", actorEmail: me.email, actorName: me.name, summary, refType: "plan-release", refId: rel.id }).catch(() => undefined);
    return NextResponse.json({ release: rel });
  }

  if (action === "suggest") {
    if (tarifIdOf(company) === "free") {
      return NextResponse.json({ error: `Vorschläge der KI gibt es ab ${TARIFE.team.name}.`, upgrade: "team" }, { status: 402 });
    }
    const rel = await suggest(company, String(body.id || ""));
    if (!rel) return NextResponse.json({ error: "Plan nicht gefunden." }, { status: 404 });
    return NextResponse.json({ release: rel });
  }

  if (action === "decide") {
    const result = await decide({
      company,
      releaseId: String(body.id || ""),
      by: me.email,
      requestId: typeof body.requestId === "string" ? body.requestId : undefined,
      slotId: typeof body.slotId === "string" ? body.slotId : undefined,
      accept: body.accept !== false,
      email: typeof body.email === "string" ? body.email : undefined,
    });
    if ("error" in result) return NextResponse.json(result, { status: 400 });
    await audit(`Plan-Entscheidung: ${result.message}`, "plan.release.decide");
    const rel = await getRelease(company.id, String(body.id || ""));
    return NextResponse.json({ ...result, release: rel });
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
