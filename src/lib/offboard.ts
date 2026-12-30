import { companyMembers } from "./company";
import { notifyUser } from "./notify";
import { schedulePath } from "./planning";
import { deleteJson, putJson } from "./store";
import type { Company, JobSite, ScheduleEntry, Shift } from "./types";
import { entriesAt, shiftsAt } from "./workdata";

/* Wenn etwas endet (Stefan, 30.12.2026, 05:17): ein Objekt wird gekündigt oder aufgegeben, eine Person geht oder
   wird umverteilt. Bisher verschwand nur der Eintrag, geplante Einsätze blieben als Waisen im Plan und niemand
   erfuhr etwas. Hier steht, was dann mit dem Plan geschieht. Gearbeitete Zeiten und Protokolle fasst nichts an:
   sie bleiben bei der Firma (Aufbewahrung).

   Was das NICHT ist: keine Kündigung eines Arbeitsvertrags. Die braucht ein unterschriebenes Blatt Papier
   (§ 623 BGB). Die App beendet nur den Zugang und räumt den Plan auf. Siehe docs/recht-ende.md. */

const same = (a?: string, b?: string) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();
const berlinDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(d);
const atSite = (e: { label?: string; title?: string }, site: string) => same(e.label, site) || (!e.label && same(e.title, site));

export type EndImpact = {
  /** Geplante Einsätze ab dem Stichtag. */
  entries: number;
  /** Betroffene Menschen mit ihrer Zahl an Einsätzen. */
  people: { email: string; name: string; entries: number }[];
  /** Läuft gerade eine Schicht? Dann endet nichts, bevor sie beendet ist. */
  running: { email: string; name: string }[];
  /** Erster und letzter betroffener Tag. */
  from?: string;
  to?: string;
  /** Auftraggeber am Objekt (nur beim Objekt). */
  clients?: string[];
};

type Hit = { email: string; name: string; entry: ScheduleEntry };

async function futureEntries(company: Company, from: string, keep: (e: ScheduleEntry, email: string) => boolean): Promise<{ hits: Hit[] }> {
  const members = await companyMembers(company.id);
  const hits: Hit[] = [];
  await Promise.all(
    members.map(async (m) => {
      const mail = m.email.toLowerCase();
      for (const e of await entriesAt(company.id, mail)) if (e.date >= from && keep(e, mail)) hits.push({ email: mail, name: m.name, entry: e });
    }),
  );
  return { hits };
}

function shape(hits: Hit[]): Pick<EndImpact, "entries" | "people" | "from" | "to"> {
  const by = new Map<string, { email: string; name: string; entries: number }>();
  for (const h of hits) by.set(h.email, { email: h.email, name: h.name, entries: (by.get(h.email)?.entries || 0) + 1 });
  const days = hits.map((h) => h.entry.date).sort();
  return { entries: hits.length, people: [...by.values()].sort((a, b) => b.entries - a.entries), from: days[0], to: days[days.length - 1] };
}

async function runningAt(company: Company, match: (s: Shift, email: string) => boolean): Promise<{ email: string; name: string }[]> {
  const members = await companyMembers(company.id);
  const out: { email: string; name: string }[] = [];
  await Promise.all(
    members.map(async (m) => {
      const mail = m.email.toLowerCase();
      const open = (await shiftsAt(company.id, mail)).some((s) => !s.endAt && match(s, mail));
      if (open) out.push({ email: mail, name: m.name });
    }),
  );
  return out;
}

/** Was hängt an diesem Objekt ab dem Stichtag? Nur lesen. */
export async function siteImpact(company: Company, site: JobSite, from = berlinDay()): Promise<EndImpact> {
  const [{ hits }, running] = await Promise.all([futureEntries(company, from, (e) => atSite(e, site.name)), runningAt(company, (s) => same(s.label, site.name))]);
  const clients = [...new Set([site.clientEmail].filter(Boolean).map((c) => String(c).toLowerCase()))];
  return { ...shape(hits), running, clients };
}

/** Was hängt an dieser Person ab dem Stichtag? Nur lesen. */
export async function memberImpact(company: Company, email: string, from = berlinDay()): Promise<EndImpact> {
  const mail = email.toLowerCase();
  const [{ hits }, running] = await Promise.all([futureEntries(company, from, (_e, m) => m === mail), runningAt(company, (_s, m) => m === mail)]);
  return { ...shape(hits), running };
}

export type EndPlan =
  | { mode: "cancel" }
  /** Objekt: Einsätze wandern an ein anderes Objekt. Person: Einsätze wandern zu einer anderen Person. */
  | { mode: "move"; to: string };

async function tell(company: Company, by: string, hits: Hit[], title: string, line: (n: number) => string): Promise<void> {
  const per = new Map<string, number>();
  for (const h of hits) per.set(h.email, (per.get(h.email) || 0) + 1);
  await Promise.all(
    [...per.entries()].filter(([mail]) => !same(mail, by)).map(([mail, n]) => notifyUser({ userEmail: mail, kind: "assignment", title, body: line(n) }).catch(() => undefined)),
  );
}

/**
 * Objekt endet: die geplanten Einsätze ab dem Stichtag fallen weg oder wandern an ein anderes Objekt.
 * Wer betroffen ist, bekommt eine Nachricht. Läuft dort gerade eine Schicht, geschieht nichts.
 */
export async function endSite(company: Company, site: JobSite, plan: EndPlan, by: { email: string; name: string }, from = berlinDay()): Promise<{ ok: true; changed: number } | { ok: false; reason: "running" | "target"; running?: { email: string; name: string }[] }> {
  const running = await runningAt(company, (s) => same(s.label, site.name));
  if (running.length) return { ok: false, reason: "running", running };
  const target = plan.mode === "move" ? (company.sites || []).find((s) => same(s.name, plan.to) && !same(s.name, site.name)) : null;
  if (plan.mode === "move" && !target) return { ok: false, reason: "target" };
  const { hits } = await futureEntries(company, from, (e) => atSite(e, site.name));
  await Promise.all(
    hits.map((h) =>
      target
        ? putJson(schedulePath(h.email, h.entry.id), { ...h.entry, label: target.name, title: same(h.entry.title, site.name) ? target.name : h.entry.title })
        : deleteJson(schedulePath(h.email, h.entry.id)),
    ),
  );
  await tell(
    company,
    by.email,
    hits,
    target ? `„${site.name}" endet, du arbeitest in „${target.name}"` : `„${site.name}" endet`,
    (n) => (target ? `${by.name} hat ${n === 1 ? "deinen Einsatz" : `deine ${n} Einsätze`} nach „${target.name}" verlegt. Die Zeiten bleiben gleich.` : `${by.name} hat ${n === 1 ? "deinen geplanten Einsatz" : `deine ${n} geplanten Einsätze`} dort abgesagt. Schau in deinen Plan.`),
  );
  return { ok: true, changed: hits.length };
}

/**
 * Person geht: ihre geplanten Einsätze ab dem Stichtag fallen weg oder gehen an eine Kollegin, einen Kollegen.
 * Überschneidet sich ein Einsatz mit dem Plan der neuen Person, bleibt er liegen und wird als offen gemeldet.
 */
export async function endMemberPlan(company: Company, email: string, plan: EndPlan, by: { email: string; name: string }, from = berlinDay()): Promise<{ ok: true; changed: number; left: number } | { ok: false; reason: "running" | "target" }> {
  const mail = email.toLowerCase();
  if ((await runningAt(company, (_s, m) => m === mail)).length) return { ok: false, reason: "running" };
  const { hits } = await futureEntries(company, from, (_e, m) => m === mail);
  if (plan.mode === "cancel") {
    await Promise.all(hits.map((h) => deleteJson(schedulePath(mail, h.entry.id))));
    return { ok: true, changed: hits.length, left: 0 };
  }
  const to = plan.to.toLowerCase();
  const heir = (await companyMembers(company.id)).find((m) => same(m.email, to) && !same(m.email, mail));
  if (!heir) return { ok: false, reason: "target" };
  const theirs = await entriesAt(company.id, to);
  const clash = (e: ScheduleEntry) => theirs.some((t) => t.date === e.date && (t.startTime || "") < (e.endTime || "24:00") && (e.startTime || "") < (t.endTime || "24:00"));
  let changed = 0;
  let left = 0;
  for (const h of hits) {
    if (clash(h.entry)) {
      left += 1;
      continue;
    }
    await putJson(schedulePath(to, h.entry.id), { ...h.entry, userEmail: to });
    await deleteJson(schedulePath(mail, h.entry.id));
    changed += 1;
  }
  if (changed && !same(to, by.email)) {
    await notifyUser({ userEmail: to, kind: "assignment", title: `${changed === 1 ? "Ein neuer Einsatz" : `${changed} neue Einsätze`} für dich`, body: `${by.name} hat dir ${changed === 1 ? "einen Einsatz" : `${changed} Einsätze`} zugeteilt. Schau in deinen Plan.` }).catch(() => undefined);
  }
  return { ok: true, changed, left };
}
