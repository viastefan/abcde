import { recordAudit } from "./audit";
import { ausfallOf, ausfallPath, ausfallPrefix, DECISIONS, fromRecord, siteOf, sortAusfall, type AusfallDecision, type AusfallItem, type AusfallRecord } from "./ausfall";
import { findUser } from "./auth";
import { coverOne } from "./autopilot";
import { companyMembers } from "./company";
import { notifyUser } from "./notify";
import { listAbsences } from "./planning";
import { berlinDateStr } from "./planist";
import { recordProtocol } from "./protocol";
import { dayDe, leadsOf, readEntry } from "./shift-request";
import { getJson, listJson, putJson } from "./store";
import type { Company, StoredUser } from "./types";
import { belongsTo, entriesAt, shiftsAt } from "./workdata";

/**
 * Nicht angetretene Schichten lesen und entscheiden: EIN Weg für die App (`api/ausfall`), für Nello und für die eigene KI (`lib/mcp/tools`).
 * So gelten überall dieselben Regeln, dieselbe Nachricht und derselbe Eintrag im Schichtprotokoll.
 */
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const low = (s: unknown) => String(s || "").trim().toLowerCase();
const first = (n: string) => n.trim().split(/\s+/)[0] || n;

export async function ausfallList(me: StoredUser, company: Company, lead: boolean, from: string, to: string): Promise<AusfallItem[]> {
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
  return list;
}

export type AusfallAnswer = { status: number; body: { error?: string; ok?: boolean; record?: AusfallRecord } };

export async function ausfallDecide(me: StoredUser, company: Company, lead: boolean, b: Record<string, unknown>): Promise<AusfallAnswer> {
  const mine = low(me.email);
  const email = low(b.email) || mine;
  const found = await readEntry(email, String(b.id || ""));
  if (!found || !(await belongsTo(company.id, email, found.entry))) return { status: 404, body: { error: "Diesen Einsatz gibt es nicht mehr." } };
  const { entry, person } = found;
  const self = email === mine;
  if (!lead && !self) return { status: 403, body: { error: "Das darf nur die Leitung." } };

  const path = ausfallPath(company.id, entry.id);
  const before = await getJson<AusfallRecord>(path).catch(() => null);
  const undo = b.decision === "offen";
  const decision = DECISIONS.includes(b.decision as AusfallDecision) ? (b.decision as AusfallDecision) : null;
  if (!decision && !undo) return { status: 400, body: { error: "Entscheidung fehlt." } };
  // Ohne Leitungsrolle geht nur „ich komme später", und nur, solange noch niemand entschieden hat.
  if (!lead && decision !== "kommt") return { status: 403, body: { error: "Das entscheidet die Leitung." } };
  if (!lead && before?.decision && before.decision !== "kommt") return { status: 409, body: { error: "Deine Leitung hat schon entschieden." } };
  const comesAt = TIME.test(String(b.comesAt || "")) ? String(b.comesAt) : undefined;
  if (decision === "kommt" && !comesAt) return { status: 400, body: { error: "Bitte sag, ab wann." } };
  if (decision === "kommt" && entry.date < berlinDateStr(new Date())) return { status: 400, body: { error: "Dieser Einsatz ist schon vorbei." } };

  const site = siteOf(entry);
  const at = new Date().toISOString();
  let toName: string | undefined;
  if (decision === "ersatz") {
    const to = low(b.to);
    const target = to && to !== email ? await findUser(to) : null;
    const inTeam = target && (low(company.ownerEmail) === to || (await companyMembers(company.id)).some((m) => low(m.email) === to && m.memberRole !== "client"));
    if (!target || !inTeam) return { status: 404, body: { error: "Diese Person ist nicht in deinem Team." } };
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
  return { status: 200, body: { ok: true, record } };
}
