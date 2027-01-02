/**
 * „Plan mit KI erstellen" (Stefan, 13.12.2026): Aus Objekten,
 * Mitarbeitenden, Verfügbarkeiten/Abwesenheiten und Arbeitstagen
 * entsteht ein Einsatzplan-ENTWURF für eine Woche oder einen Monat.
 *
 * Gesetz: Zahlen, Zeiten, Konflikte und Reihenfolge rechnet die feste
 * Logik (Bedarf → Verlauf → Vorgabe, Konflikt-Engine und Scoring aus
 * lib/assignment.ts). Das Sprachmodell DEUTET nur: Es darf je Platz
 * unter den geprüften Kandidaten wählen (nie eine fremde Person) und
 * schreibt eine kurze Zusammenfassung. Ohne Schlüssel bleibt der
 * Entwurf vollständig — dann steht ehrlich „nach festen Regeln geplant".
 *
 * Nichts wird gebucht, bevor der Admin den Entwurf übernimmt
 * (`confirmDraft`). Beim Übernehmen wird jeder Platz gegen den
 * aktuellen Stand neu geprüft.
 */
import { randomUUID } from "crypto";
import {
  addDays,
  datesBetween,
  entryConflicts,
  listDemands,
  loadPeople,
  planningSettings,
  scoreCandidates,
  type PersonData,
} from "../assignment";
import { companyMembers } from "../company";
import { notifyUser } from "../notify";
import { getJson, listJson, putJson } from "../store";
import { weekdayOf, type Company, type JobSite, type ScheduleEntry } from "../types";
import { callAnthropic, textOf, TASK_TIER } from "./config";

export type DraftCandidate = { email: string; name: string; score: number; reasons: string[] };

export type DraftSlot = {
  id: string;
  siteId?: string;
  siteName: string;
  date: string;
  startTime: string;
  endTime: string;
  /** Woher die Zeit stammt: hinterlegter Bedarf, bisheriger Verlauf, Rhythmus des Objekts (Reinigungsart), Vorgabe im Sheet. */
  source: "bedarf" | "verlauf" | "rhythmus" | "vorgabe";
  /** Wochenplan per Satz (lib/ai/week-plan): fester Schlüssel des Platzes, damit Änderungen der Leitung einen neuen Lauf überstehen. */
  key?: string;
  /** Kein Mensch gefunden: warum nicht, ehrlich und ohne den Grund einer Abwesenheit. */
  gap?: string;
  /** Hinweis, der nichts sperrt (langer Tag, selbst gewählt trotz Bedenken). */
  warn?: string;
  demandId?: string;
  email?: string;
  name?: string;
  /** Warum diese Person — echte Gründe aus den Daten (oder die Begründung der KI). */
  why?: string;
  candidates: DraftCandidate[];
};

export type PlanDraft = {
  id: string;
  companyId: string;
  from: string;
  to: string;
  scope: "woche" | "monat";
  siteIds: string[];
  slots: DraftSlot[];
  summary: string;
  mode: "ki" | "regeln";
  status: "entwurf" | "uebernommen" | "verworfen";
  createdBy: string;
  createdAt: string;
  confirmedAt?: string;
  createdEntries?: { id: string; email: string; slotId?: string }[];
  /** Wochenplan per Satz: der gelesene Auftrag, was die Leitung von Hand geändert hat und Hinweise (Feiertag, Wetter). */
  order?: import("./week-plan").WeekOrder;
  pins?: Record<string, import("./week-plan").SlotPin>;
  notes?: string[];
};

export type SlotDefaults = { startTime: string; endTime: string; weekdays: number[] };

const draftPath = (companyId: string, id: string) => `tmax/ai-plans/${companyId}/${id}.json`;
const schedulePrefix = (email: string) => `tmax/schedule/${encodeURIComponent(email.toLowerCase())}/`;

export async function getDraft(companyId: string, id: string): Promise<PlanDraft | null> {
  return getJson<PlanDraft>(draftPath(companyId, id));
}
export async function saveDraft(d: PlanDraft) {
  await putJson(draftPath(d.companyId, d.id), d);
}

export function berlinToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
}

/** Zeitraum: Woche = Mo–So ab dem Montag von `start`, Monat = Kalendermonat von `start`. */
export function rangeFor(scope: "woche" | "monat", start: string): { from: string; to: string } {
  if (scope === "woche") {
    const monday = addDays(start, -weekdayOf(start));
    return { from: monday, to: addDays(monday, 6) };
  }
  const [y, m] = start.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${start.slice(0, 7)}-01`, to: `${start.slice(0, 7)}-${String(last).padStart(2, "0")}` };
}

const label = (e: ScheduleEntry) => (e.label || e.title || "").trim().toLowerCase();

/** Hat ein Objekt einen festgelegten Plan? (aktiver Bedarf oder Einsätze in den nächsten 14 Tagen) */
export async function sitesWithoutPlan(company: Company): Promise<JobSite[]> {
  const sites = company.sites || [];
  if (!sites.length) return [];
  const demands = (await listDemands(company.id)).filter((d) => d.active);
  const people = await teamPeople(company);
  const today = berlinToday();
  const until = addDays(today, 14);
  const upcoming = people.flatMap((p) => p.entries).filter((e) => e.date >= today && e.date <= until);
  return sites.filter((s) => {
    const n = s.name.trim().toLowerCase();
    if (demands.some((d) => d.siteName.trim().toLowerCase() === n)) return false;
    return !upcoming.some((e) => label(e) === n);
  });
}

/** Team ohne Auftraggeber (Clients bekommen keine Einsätze). */
export async function teamPeople(company: Company): Promise<PersonData[]> {
  const members = await companyMembers(company.id);
  const clients = new Set(
    members.filter((m) => (m.memberRole || "worker") === "client").map((m) => m.email.toLowerCase()),
  );
  return (await loadPeople(company)).filter((p) => !clients.has(p.user.email.toLowerCase()));
}

/** Typische Zeiten eines Objekts aus den letzten 8 Wochen. */
function historyPattern(site: JobSite, people: PersonData[], before: string) {
  const n = site.name.trim().toLowerCase();
  const since = addDays(before, -56);
  const past = people
    .flatMap((p) => p.entries)
    .filter((e) => label(e) === n && e.date < before && e.date >= since && e.endTime);
  const byDay = new Map<number, Map<string, { count: number; weeks: Set<string> }>>();
  for (const e of past) {
    const wd = weekdayOf(e.date);
    const key = `${e.startTime}-${e.endTime}`;
    const m = byDay.get(wd) || new Map();
    const cur = m.get(key) || { count: 0, weeks: new Set<string>() };
    cur.count += 1;
    cur.weeks.add(addDays(e.date, -wd));
    m.set(key, cur);
    byDay.set(wd, m);
  }
  const weeksSeen = new Set(past.map((e) => addDays(e.date, -weekdayOf(e.date)))).size;
  const out: { weekday: number; startTime: string; endTime: string }[] = [];
  for (const [wd, m] of byDay) {
    const best = [...m.entries()].sort((a, b) => b[1].count - a[1].count)[0];
    if (!best) continue;
    // Nur echte Muster: mindestens zwei Wochen, wenn es mehr Verlauf gibt.
    if (weeksSeen >= 2 && best[1].weeks.size < 2) continue;
    const [startTime, endTime] = best[0].split("-");
    out.push({ weekday: wd, startTime, endTime });
  }
  return out;
}

function overlaps(aS: string, aE: string, bS: string, bE: string) {
  return aS < bE && bS < aE;
}

/**
 * Entwurf rechnen. `siteIds` leer = alle Objekte ohne festgelegten Plan
 * (gibt es keine, alle Objekte).
 */
export async function buildDraft(opts: {
  company: Company;
  scope: "woche" | "monat";
  start: string;
  siteIds?: string[];
  defaults: SlotDefaults;
  createdBy: string;
  aiKey?: string | null;
}): Promise<PlanDraft> {
  const { company } = opts;
  const range = rangeFor(opts.scope, opts.start);
  const today = berlinToday();
  const from = range.from < today ? today : range.from;
  const all = company.sites || [];
  let sites = opts.siteIds?.length ? all.filter((s) => opts.siteIds!.includes(s.id)) : await sitesWithoutPlan(company);
  if (!sites.length && !opts.siteIds?.length) sites = all;

  const settings = planningSettings(company);
  const people = await teamPeople(company);
  const demands = (await listDemands(company.id)).filter((d) => d.active);
  const workdays = company.workdays?.length ? company.workdays : [0, 1, 2, 3, 4];
  const existing = people.flatMap((p) => p.entries);

  type Raw = Omit<DraftSlot, "id" | "candidates">;
  const raw: Raw[] = [];
  for (const site of sites) {
    const n = site.name.trim().toLowerCase();
    const siteDemands = demands.filter((d) => d.siteName.trim().toLowerCase() === n);
    const pattern = siteDemands.length ? [] : historyPattern(site, people, today);
    for (const date of datesBetween(from, range.to)) {
      const wd = weekdayOf(date);
      const wants: { startTime: string; endTime: string; count: number; source: DraftSlot["source"]; demandId?: string }[] = [];
      if (siteDemands.length) {
        for (const d of siteDemands) {
          if (date < d.validFrom || (d.validTo && date > d.validTo) || !d.weekdays.includes(wd)) continue;
          wants.push({ startTime: d.startTime, endTime: d.endTime, count: d.headcount, source: "bedarf", demandId: d.id });
        }
      } else if (pattern.length) {
        for (const p of pattern.filter((x) => x.weekday === wd)) {
          wants.push({ startTime: p.startTime, endTime: p.endTime, count: 1, source: "verlauf" });
        }
      } else {
        const days = opts.defaults.weekdays.length ? opts.defaults.weekdays : workdays;
        if (days.includes(wd)) {
          wants.push({ startTime: opts.defaults.startTime, endTime: opts.defaults.endTime, count: 1, source: "vorgabe" });
        }
      }
      for (const w of wants) {
        const filled = existing.filter(
          (e) => e.date === date && label(e) === n && overlaps(e.startTime, e.endTime || e.startTime, w.startTime, w.endTime),
        ).length;
        for (let i = filled; i < w.count; i++) {
          raw.push({ siteId: site.id, siteName: site.name, date, startTime: w.startTime, endTime: w.endTime, source: w.source, demandId: w.demandId });
        }
      }
    }
  }
  raw.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));

  const assigned = new Map<string, ScheduleEntry[]>();
  const slots: DraftSlot[] = raw.slice(0, 400).map((r) => {
    const candidates = draftCandidates(
      { date: r.date, startTime: r.startTime, endTime: r.endTime, siteName: r.siteName, demandId: r.demandId },
      people,
      settings,
      assigned,
      workdays,
      company.ownerEmail,
    );
    const top = candidates[0];
    if (top) {
      const key = top.email.toLowerCase();
      const list = assigned.get(key) || [];
      list.push({ id: `draft-${r.date}-${r.startTime}-${list.length}`, userEmail: top.email, date: r.date, startTime: r.startTime, endTime: r.endTime, title: r.siteName, label: r.siteName, createdAt: new Date().toISOString() });
      assigned.set(key, list);
    }
    return {
      ...r,
      id: randomUUID(),
      email: top?.email.toLowerCase(),
      name: top?.name,
      why: top?.reasons.join(", ") || undefined,
      candidates,
    };
  });

  const draft: PlanDraft = {
    id: randomUUID(),
    companyId: company.id,
    from,
    to: range.to,
    scope: opts.scope,
    siteIds: sites.map((s) => s.id),
    slots,
    summary: ruleSummary(slots, sites.length),
    mode: "regeln",
    status: "entwurf",
    createdBy: opts.createdBy.toLowerCase(),
    createdAt: new Date().toISOString(),
  };

  if (opts.aiKey && slots.length) await refineWithModel(draft, opts.aiKey).catch(() => undefined);
  await saveDraft(draft);
  return draft;
}

/** Harter Konflikt — „keine Verfügbarkeit hinterlegt" zählt bei bestätigten Schritten nicht als Sperre. */
export function hardBlock(conflicts: { type: string; severity: string; message: string }[]) {
  return conflicts.find((c) => c.severity === "block" && !(c.type === "availability" && /keine Verfügbarkeit/.test(c.message)));
}

/**
 * Kandidaten je Platz: zuerst das Scoring der Auto-Einteilung (harte
 * Filter + weiches Scoring). Wer KEINE Verfügbarkeit hinterlegt hat,
 * fällt dort hart raus — für einen Entwurf (den der Admin prüft) zählt
 * er an Arbeitstagen trotzdem, nachrangig und ehrlich begründet.
 */
export function draftCandidates(
  slot: { date: string; startTime: string; endTime?: string; siteName?: string; demandId?: string },
  people: PersonData[],
  settings: ReturnType<typeof planningSettings>,
  assigned: Map<string, ScheduleEntry[]>,
  workdays: number[],
  ownerEmail?: string,
): DraftCandidate[] {
  const base = scoreCandidates(slot, people, settings, assigned);
  const have = new Set(base.map((c) => c.email.toLowerCase()));
  const extra: DraftCandidate[] = [];
  if (workdays.includes(weekdayOf(slot.date))) {
    for (const p of people) {
      const email = p.user.email.toLowerCase();
      if (have.has(email)) continue;
      const conflicts = entryConflicts(p, slot, settings, assigned.get(email) || []);
      const blocks = conflicts.filter((c) => c.severity === "block");
      if (blocks.length !== 1 || blocks[0].type !== "availability" || !/keine Verfügbarkeit/.test(blocks[0].message)) continue;
      const month = slot.date.slice(0, 7);
      const load = [...p.entries, ...(assigned.get(email) || [])].filter((e) => e.date.startsWith(month)).length;
      const sameSite = p.entries.some((e) => label(e) === (slot.siteName || "").trim().toLowerCase());
      extra.push({
        email: p.user.email,
        name: p.user.name,
        // Der Inhaber plant — er kommt erst nach dem Team dran.
        score: -3 - load * 0.5 + (sameSite ? 2 : 0) - (email === ownerEmail?.toLowerCase() ? 3 : 0),
        reasons: [sameSite ? "Kennt das Objekt" : "Arbeitstag", "Keine Verfügbarkeit hinterlegt"],
      });
    }
  }
  return [...base, ...extra.sort((a, b) => b.score - a.score)].slice(0, 4);
}

function ruleSummary(slots: DraftSlot[], _sites: number): string {
  const siteCount = new Set(slots.map((s) => s.siteName)).size;
  if (!slots.length) return "Im Zeitraum ist alles besetzt — es gibt nichts zu planen.";
  const open = slots.filter((s) => !s.email).length;
  const people = new Set(slots.filter((s) => s.email).map((s) => s.email)).size;
  return `${slots.length} ${slots.length === 1 ? "Einsatz" : "Einsätze"} an ${siteCount} ${siteCount === 1 ? "Objekt" : "Objekten"}, verteilt auf ${people} ${people === 1 ? "Person" : "Personen"}${open ? `. ${open} ohne passende Person` : ""}.`;
}

/**
 * Die KI wählt je Platz unter den geprüften Kandidaten und fasst
 * zusammen. Jede Wahl wird gegen die Kandidaten-Liste validiert.
 */
async function refineWithModel(draft: PlanDraft, key: string) {
  const sample = draft.slots.slice(0, 120).map((s) => ({
    id: s.id,
    objekt: s.siteName,
    tag: s.date,
    zeit: `${s.startTime}-${s.endTime}`,
    vorschlag: s.email || null,
    kandidaten: s.candidates.map((c) => ({ email: c.email, name: c.name, punkte: c.score, gruende: c.reasons })),
  }));
  const res = await callAnthropic({
    key,
    tier: TASK_TIER.planDraft,
    meter: { companyId: draft.companyId, kind: "plan" },
    timeoutMs: 40_000,
    guard: { places: [...new Set(draft.slots.map((s) => s.siteName))] },
    body: {
      max_tokens: 2400,
      system:
        "Du bist Iris, die Planungs-KI von Stundello (Reinigungsbetriebe). Du bekommst einen fertig gerechneten Einsatzplan-Entwurf mit geprüften Kandidaten je Platz (Konflikte, Abwesenheiten und Ruhezeiten sind schon ausgeschlossen). Aufgabe: Wähle je Platz die beste Person NUR aus den Kandidaten — achte auf faire Verteilung, Kontinuität am Objekt und wenig Wechsel am selben Tag. Ändere nur, wo es klar besser ist. Erfinde nichts. Antworte AUSSCHLIESSLICH mit JSON: {\"wahl\":[{\"id\":\"…\",\"email\":\"…\",\"warum\":\"kurzer Grund\"}],\"zusammenfassung\":\"ein bis zwei kurze Sätze auf Deutsch\"}. In \"wahl\" nur Plätze, die du änderst.",
      messages: [{ role: "user", content: JSON.stringify({ zeitraum: `${draft.from} bis ${draft.to}`, plaetze: sample }) }],
    },
  });
  if (!res.ok) return;
  const text = textOf(res.data);
  const m = /\{[\s\S]*\}/.exec(text);
  if (!m) return;
  let parsed: { wahl?: { id?: string; email?: string; warum?: string }[]; zusammenfassung?: string };
  try {
    parsed = JSON.parse(m[0]);
  } catch {
    return;
  }
  for (const w of parsed.wahl || []) {
    const slot = draft.slots.find((s) => s.id === w.id);
    const cand = slot?.candidates.find((c) => c.email.toLowerCase() === String(w.email || "").toLowerCase());
    if (!slot || !cand) continue;
    slot.email = cand.email.toLowerCase();
    slot.name = cand.name;
    if (typeof w.warum === "string" && w.warum.trim()) slot.why = w.warum.trim().slice(0, 140);
  }
  if (typeof parsed.zusammenfassung === "string" && parsed.zusammenfassung.trim()) {
    draft.summary = parsed.zusammenfassung.trim().slice(0, 300);
  }
  draft.mode = "ki";
}

/**
 * Entwurf übernehmen: legt echte Einsätze an. `choices` überschreibt die
 * Person je Platz (null = Platz weglassen); nur Personen aus dem Team.
 * Jeder Platz wird gegen den aktuellen Stand neu geprüft.
 */
export async function confirmDraft(opts: {
  company: Company;
  draftId: string;
  choices: Record<string, string | null>;
  decidedBy: string;
}): Promise<{ draft: PlanDraft; created: number; skipped: string[] } | { error: string }> {
  const draft = await getDraft(opts.company.id, opts.draftId);
  if (!draft) return { error: "Entwurf nicht gefunden." };
  if (draft.status !== "entwurf") return { error: "Dieser Entwurf wurde schon übernommen oder verworfen." };
  const settings = planningSettings(opts.company);
  const people = await teamPeople(opts.company);
  const byEmail = new Map(people.map((p) => [p.user.email.toLowerCase(), p]));
  const extra = new Map<string, ScheduleEntry[]>();
  const created: { id: string; email: string; slotId?: string }[] = [];
  const skipped: string[] = [];
  const perPerson = new Map<string, number>();
  const firstOf = new Map<string, ScheduleEntry>();

  for (const slot of draft.slots) {
    const choice = Object.prototype.hasOwnProperty.call(opts.choices, slot.id) ? opts.choices[slot.id] : slot.email;
    if (!choice) continue;
    const email = choice.toLowerCase();
    const person = byEmail.get(email);
    if (!person) {
      skipped.push(`${slot.siteName} ${slot.date}: Person gehört nicht zum Team`);
      continue;
    }
    const conflicts = entryConflicts(person, slot, settings, extra.get(email) || []);
    const block = conflicts.find(
        (c) => c.severity === "block" && !(c.type === "availability" && /keine Verfügbarkeit/.test(c.message)),
      );
    if (block) {
      skipped.push(`${slot.siteName} ${slot.date}: ${block.message}`);
      continue;
    }
    const entry: ScheduleEntry = {
      id: randomUUID(),
      userEmail: email,
      companyId: opts.company.id,
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      title: slot.siteName,
      label: slot.siteName,
      demandId: slot.demandId,
      assignedBy: opts.decidedBy.toLowerCase(),
      createdAt: new Date().toISOString(),
    };
    await putJson(`${schedulePrefix(email)}${entry.id}.json`, entry);
    extra.set(email, [...(extra.get(email) || []), entry]);
    created.push({ id: entry.id, email, slotId: slot.id });
    slot.email = email;
    slot.name = person.user.name;
    perPerson.set(email, (perPerson.get(email) || 0) + 1);
    const first = firstOf.get(email);
    if (!first || `${entry.date}${entry.startTime}` < `${first.date}${first.startTime}`) firstOf.set(email, entry);
  }
  draft.status = "uebernommen";
  draft.confirmedAt = new Date().toISOString();
  draft.createdEntries = created;
  await saveDraft(draft);
  // Leise: eine Sammel-Meldung je Person statt einer je Einsatz.
  for (const [email, n] of perPerson) {
    if (email === opts.decidedBy.toLowerCase()) continue;
    await notifyUser({
      userEmail: email,
      companyId: opts.company.id,
      kind: "assignment",
      title: n === 1 ? "Neuer Einsatz für dich" : `${n} neue Einsätze für dich`,
      body: `${n} ${n === 1 ? "Einsatz" : "Einsätze"} von ${fmt(draft.from)} bis ${fmt(draft.to)} — schau in deinen Plan.`,
      from: opts.decidedBy.toLowerCase(),
      // Der erste Einsatz steht als Karte in der Nachricht und öffnet sich beim Antippen (wie beim Planen von Hand).
      ...(firstOf.get(email) ? (() => { const e = firstOf.get(email)!; return { ref: { type: "shift" as const, id: e.id, email }, plan: { date: e.date, startTime: e.startTime, endTime: e.endTime, place: e.label || e.title, title: e.title, change: "neu" as const, count: n } }; })() : {}),
    }).catch(() => undefined);
  }
  return { draft, created: created.length, skipped };
}

export async function discardDraft(companyId: string, id: string) {
  const d = await getDraft(companyId, id);
  if (!d || d.status !== "entwurf") return;
  d.status = "verworfen";
  await saveDraft(d);
}

export async function listDrafts(companyId: string): Promise<PlanDraft[]> {
  const all = await listJson<PlanDraft>(`tmax/ai-plans/${companyId}/`);
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function fmt(d: string) {
  const [, m, day] = d.split("-");
  return `${Number(day)}.${Number(m)}.`;
}
