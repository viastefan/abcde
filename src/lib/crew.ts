import { companyById, companyMembers, companyOfUser } from "./company";
import { findUser } from "./auth";
import type { ScheduleEntry, StoredUser } from "./types";
import { entriesAt } from "./workdata";

/**
 * Wer mit mir zusammen eingeteilt ist: gleicher Tag, gleiches Objekt, die Zeiten überschneiden sich (Stefan, 31.12.2026, 12:06: „falls ich
 * zusammen mit einem putze, soll der da auch rein als Profilbild"). Nur Team, nie Auftraggeber, und nur an eigenen Einsätzen.
 */
export type CrewFace = { name: string; email: string; avatarUrl?: string; startTime: string; endTime?: string };

const place = (e: { label?: string; title: string }) => (e.label || e.title || "").trim().toLowerCase();
const min = (t?: string) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : NaN);

/** Überschneiden sich zwei Einsätze am selben Tag? Ohne Ende gilt der ganze Rest des Tages, über Mitternacht zählt weiter. */
export function overlaps(a: Pick<ScheduleEntry, "startTime" | "endTime">, b: Pick<ScheduleEntry, "startTime" | "endTime">): boolean {
  const span = (e: typeof a) => {
    const from = min(e.startTime), to = min(e.endTime);
    return [from, Number.isFinite(to) ? (to > from ? to : to + 1440) : 1440] as const;
  };
  const [a1, a2] = span(a), [b1, b2] = span(b);
  return Number.isFinite(a1) && Number.isFinite(b1) ? a1 < b2 && b1 < a2 : true;
}

export function crewOf(mine: ScheduleEntry, others: { person: { name: string; email: string; avatarUrl?: string }; entries: ScheduleEntry[] }[]): CrewFace[] {
  const at = place(mine);
  if (!at) return [];
  return others.flatMap(({ person, entries }) => {
    const hit = entries.find((e) => e.date === mine.date && place(e) === at && overlaps(e, mine));
    return hit ? [{ name: person.name, email: person.email.toLowerCase(), avatarUrl: person.avatarUrl, startTime: hit.startTime, endTime: hit.endTime }] : [];
  });
}

type Team = { person: { name: string; email: string; avatarUrl?: string }; entries: ScheduleEntry[] }[];
/** Der Plan des Teams, zwei Minuten gemerkt: sonst liest jedes Öffnen des Kalenders bei jeder Kraft den Plan aller neu (Kosten). */
const seen = new Map<string, { at: number; team: Team }>();

async function teamPlan(companyId: string): Promise<Team> {
  const hit = seen.get(companyId);
  if (hit && Date.now() - hit.at < 120_000) return hit.team;
  const company = await companyById(companyId);
  if (!company) return [];
  const [owner, members] = await Promise.all([findUser(company.ownerEmail), companyMembers(companyId)]);
  const people = [...(owner ? [owner] : []), ...members.filter((m) => m.memberRole !== "client" && m.email.toLowerCase() !== company.ownerEmail.toLowerCase())];
  const team = await Promise.all(people.map(async (p) => ({ person: { name: p.name, email: p.email, avatarUrl: p.avatarUrl }, entries: await entriesAt(companyId, p.email) })));
  seen.set(companyId, { at: Date.now(), team });
  return team;
}

/** Einsatz-Id → wer noch da ist. Nur Einsätze der letzten und nächsten 45 Tage. */
export async function withCrew(me: StoredUser, entries: ScheduleEntry[], today: string): Promise<(ScheduleEntry & { crew?: CrewFace[] })[]> {
  const day = (n: number) => new Date(Date.parse(`${today}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const from = day(-45), to = day(45), mail = me.email.toLowerCase();
  const home = (await companyOfUser(me))?.id;
  const ids = [...new Set(entries.filter((e) => e.date >= from && e.date <= to).map((e) => e.companyId || home).filter((x): x is string => Boolean(x)))];
  const plans = new Map(await Promise.all(ids.map(async (id) => [id, (await teamPlan(id)).filter((t) => t.person.email.toLowerCase() !== mail)] as const)));
  return entries.map((e) => {
    const team = plans.get(e.companyId || home || "");
    if (!team || e.date < from || e.date > to) return e;
    const crew = crewOf(e, team);
    return crew.length ? { ...e, crew } : e;
  });
}
