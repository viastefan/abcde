import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { ausfallOf, ausfallPath, ausfallPrefix, DECISIONS, fromRecord, siteOf, sortAusfall, type AusfallDecision, type AusfallItem, type AusfallRecord } from "@/lib/ausfall";
import { coverChoices, coverOne } from "@/lib/autopilot";
import { companyMembers, companyOfUser, leadsCompany } from "@/lib/company";
import { addDays } from "@/lib/assignment";
import { notifyUser } from "@/lib/notify";
import { listAbsences } from "@/lib/planning";
import { berlinDateStr } from "@/lib/planist";
import { recordProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { dayDe, leadsOf, readEntry } from "@/lib/shift-request";
import { getJson, listJson, putJson } from "@/lib/store";
import type { Company, StoredUser } from "@/lib/types";
import { belongsTo, entriesAt, shiftsAt } from "@/lib/workdata";

/**
 * Nicht angetreten (lib/ausfall): rot ohne Absage, gelb mit Ansage.
 *   GET ?from&to            { lead, items, open }   Leitung: alle, sonst nur die eigenen (sonst: sieben Tage zurück, 45 voraus)
 *   GET ?ersatz=ID&email=   { people }              wer einspringen könnte (nur Leitung)
 *   PATCH { id, email, decision, comesAt?, to?, note? }
 *        Leitung: kommt | ersatz | entschuldigt | unentschuldigt | offen (Entscheidung zurücknehmen)
 *        Person selbst: nur „kommt" mit Uhrzeit
 */
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const low = (s: unknown) => String(s || "").trim().toLowerCase();
const first = (n: string) => n.trim().split(/\s+/)[0] || n;

async function context(): Promise<{ res: NextResponse } | { res?: undefined; me: StoredUser; company: Company; lead: boolean }> {
  const session = await currentUser();
  if (!session) return { res: json({ error: "Bitte melde dich neu an." }, 401) };
  const me = await findUser(session.email);
  const company = me ? await companyOfUser(me) : null;
  if (!me || !company) return { res: json({ error: "Du gehörst noch zu keiner Firma." }, 400) };
  // Auftraggeber sehen das Team nicht.
  if (me.memberRole === "client") return { res: json({ error: "Das darf nur das Team." }, 403) };
  return { me, company, lead: leadsCompany(me, company) };
}

export async function GET(req: Request) {
  const c = await context();
  if (c.res) return c.res;
  const { me, company, lead } = c;
  const q = new URL(req.url).searchParams;

  const cover = q.get("ersatz");
  if (cover) {
    if (!lead) return json({ error: "Das darf nur die Leitung." }, 403);
    const found = await readEntry(low(q.get("email")), cover);
    if (!found || !(await belongsTo(company.id, found.person.email, found.entry))) return json({ error: "Diesen Einsatz gibt es nicht mehr." }, 404);
    return json({ people: await coverChoices(company, found.entry, found.person.email) });
  }

  const today = berlinDateStr(new Date());
  const from = DATE.test(q.get("from") || "") ? q.get("from")! : addDays(today, -7);
  const to = DATE.test(q.get("to") || "") ? q.get("to")! : addDays(today, 45);
  if (to < from || addDays(from, 62) < to) return json({ error: "Bitte wähle einen gültigen Zeitraum (höchstens 62 Tage)." }, 400);

  let people: StoredUser[] = [me];
  if (lead) {
    const owner = await findUser(company.ownerEmail);
    const all = [...(owner ? [owner] : []), me, ...(await companyMembers(company.id))].filter((p) => p.memberRole !== "client");
    people = all.filter((p, i) => all.findIndex((x) => low(x.email) === low(p.email)) === i);
  }
  const [absences, kept] = await Promise.all([listAbsences(company.id), listJson<AusfallRecord>(ausfallPrefix(company.id))]);
  const records = new Map(kept.map((r) => [`${r.email}|${r.id}`, r]));
  const seen = new Set<string>();
  const now = Date.now();
  const items: AusfallItem[] = [];
  await Promise.all(
    people.map(async (p) => {
      const mail = low(p.email);
      const entries = (await entriesAt(company.id, mail)).filter((e) => e.date >= from && e.date <= to);
      if (!entries.length) return;
      const shifts = await shiftsAt(company.id, mail);
      for (const entry of entries) {
        const key = `${mail}|${entry.id}`;
        seen.add(key);
        const item = ausfallOf({ entry, person: { email: mail, name: p.name }, companyId: company.id, shifts, absences, record: records.get(key), now });
        if (item) items.push(item);
      }
    }),
  );
  // Belege, deren Einsatz nicht mehr bei der Person steht: abgesagt oder jemand springt ein.
  const mails = new Set(people.map((p) => low(p.email)));
  for (const r of kept) if (r.date >= from && r.date <= to && mails.has(r.email) && !seen.has(`${r.email}|${r.id}`)) items.push(fromRecord(r));
  const list = sortAusfall(items);
  return json({ lead, today, items: list, open: list.filter((i) => i.open).length });
}

export async function PATCH(req: Request) {
  const c = await context();
  if (c.res) return c.res;
  const { me, company, lead } = c;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const mine = low(me.email);
  const email = low(b.email) || mine;
  const found = await readEntry(email, String(b.id || ""));
  if (!found || !(await belongsTo(company.id, email, found.entry))) return json({ error: "Diesen Einsatz gibt es nicht mehr." }, 404);
  const { entry, person } = found;
  const self = email === mine;
  if (!lead && !self) return json({ error: "Das darf nur die Leitung." }, 403);

  const path = ausfallPath(company.id, entry.id);
  const before = await getJson<AusfallRecord>(path).catch(() => null);
  const undo = b.decision === "offen";
  const decision = DECISIONS.includes(b.decision as AusfallDecision) ? (b.decision as AusfallDecision) : null;
  if (!decision && !undo) return json({ error: "Entscheidung fehlt." }, 400);
  // Ohne Leitungsrolle geht nur „ich komme später", und nur, solange noch niemand entschieden hat.
  if (!lead && decision !== "kommt") return json({ error: "Das entscheidet die Leitung." }, 403);
  if (!lead && before?.decision && before.decision !== "kommt") return json({ error: "Deine Leitung hat schon entschieden." }, 409);
  const comesAt = TIME.test(String(b.comesAt || "")) ? String(b.comesAt) : undefined;
  if (decision === "kommt" && !comesAt) return json({ error: "Bitte sag, ab wann." }, 400);
  if (decision === "kommt" && entry.date < berlinDateStr(new Date())) return json({ error: "Dieser Einsatz ist schon vorbei." }, 400);

  const site = siteOf(entry);
  const at = new Date().toISOString();
  let toName: string | undefined;
  if (decision === "ersatz") {
    const to = low(b.to);
    const target = to && to !== email ? await findUser(to) : null;
    const inTeam = target && (low(company.ownerEmail) === to || (await companyMembers(company.id)).some((m) => low(m.email) === to && m.memberRole !== "client"));
    if (!target || !inTeam) return json({ error: "Diese Person ist nicht in deinem Team." }, 404);
    await coverOne(company, { email, name: person.name }, entry, { email: to, name: target.name }, { email: mine, name: me.name });
    toName = target.name;
  }
  const record: AusfallRecord = {
    id: entry.id, companyId: company.id, email, name: person.name, date: entry.date, startTime: entry.startTime, endTime: entry.endTime, site,
    art: "ohne",
    ...(decision ? { decision } : {}),
    ...(decision === "entschuldigt" ? { status: "genehmigt" as const } : {}),
    ...(self && decision === "kommt" ? { saidAt: at } : before?.saidAt ? { saidAt: before.saidAt } : {}),
    ...(comesAt && decision === "kommt" ? { comesAt } : {}),
    ...(toName ? { toName } : {}),
    ...(typeof b.note === "string" && b.note.trim() ? { note: b.note.trim().slice(0, 300) } : {}),
    by: mine, byName: me.name, at,
  };
  await putJson(path, record);

  const words = undo ? "Entscheidung zurückgenommen"
    : decision === "kommt" ? `kommt später, ab ${comesAt} Uhr`
    : decision === "ersatz" ? `nicht angetreten, ${toName} springt ein`
    : decision === "entschuldigt" ? "nicht angetreten, entschuldigt"
    : "nicht angetreten, unentschuldigt";
  const summary = `${person.name}: ${words}. ${site}, ${entry.date}, geplant ab ${entry.startTime} Uhr`;
  await Promise.all([
    recordProtocol(company.id, { kind: "shift.missed", actorEmail: mine, actorName: me.name, summary, refType: "schedule", refId: entry.id }).catch(() => undefined),
    recordAudit({ actorEmail: mine, actorName: me.name, targetEmail: email, action: "shift.missed", summary }).catch(() => undefined),
  ]);

  const where = `${site}, ${dayDe(entry.date)}, geplant ab ${entry.startTime} Uhr.`;
  const ref = { type: "shift" as const, id: entry.id, email };
  if (self && decision === "kommt") {
    for (const l of await leadsOf(company)) if (l !== mine) await notifyUser({ userEmail: l, companyId: company.id, kind: "shift.start", title: `${first(me.name)} kommt später`, body: `Ab ${comesAt} Uhr. ${where}`, ref }).catch(() => undefined);
  } else if (!self && !undo) {
    const title = decision === "kommt" ? `Eingetragen: du kommst um ${comesAt} Uhr` : decision === "ersatz" ? `${first(toName || "")} springt für dich ein` : decision === "entschuldigt" ? "Dein Fehlen ist entschuldigt" : "Schicht nicht angetreten";
    const more = decision === "unentschuldigt" ? " Das ist als unentschuldigt festgehalten. Stimmt das nicht, melde dich bei deiner Leitung." : "";
    await notifyUser({ userEmail: email, companyId: company.id, kind: "shift.decision", title, body: `${where}${more}`, ...(decision === "ersatz" ? {} : { ref }) }).catch(() => undefined);
  }
  return json({ ok: true, record });
}
