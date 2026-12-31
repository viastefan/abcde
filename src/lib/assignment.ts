import { breakFor, RULES, type Country } from "./region";
import { countryPlanning } from "./region-server";
import { entriesAt } from "./workdata";
import { randomUUID } from "crypto";
import { getAvailabilityV2, listExceptions, windowsForDate, withinWindows } from "./availability2";
import { companyMembers, companyOfUser } from "./company";
import { notifyUser } from "./notify";
import { absencePrefix, approvedAbsenceOn } from "./planning";
import { berlinDateStr } from "./planist";
import { deleteJson, getJson, listJson, putJson } from "./store";
import {
  DEFAULT_PLANNING,
  weekdayOf,
  type Absence,
  type AssignmentProposal,
  type AssignmentRun,
  type Company,
  type PlanningSettings,
  type ScheduleEntry,
  type StaffingDemand,
  type StoredUser,
} from "./types";

/**
 * Auto-Einteilung (Integrationsplan Phase 2+3): Wochen-Engine auf
 * dem cover.ts-Scoring. Harte Filter (Kandidat fällt raus):
 * Abwesenheit, Kollision, Verfügbarkeitsfenster, Ruhezeit (Standard
 * 11 h), Tages-Maximum je Land (lib/region), Wochen-Cap (Standard 48 h), fehlende
 * Qualifikation. Weiches Scoring wie im Plan (Objekt +3, Bereich +2,
 * Wunsch-Fenster +2, „lieber nicht" −2, Fairness, Kontinuität +1).
 * Der Lauf SCHLÄGT VOR — gebucht wird erst per Admin-Bestätigung
 * (decideProposal). Krank-Ersatz = Re-Solve nur für die betroffenen
 * Einsätze, alles andere bleibt gepinnt.
 * Regelkatalog nach Timefold-Vorbild (Apache-2.0) in TS nachgebaut;
 * Klacks/Kimai (AGPL) nur als Verhaltens-Vorbild (Clean-Room).
 */

export function planningSettings(company: Company | null | undefined): PlanningSettings {
  const land = countryPlanning(company);
  return { ...DEFAULT_PLANNING, ...land, ...(company?.planning || {}), country: land.country };
}

const schedulePrefix = (email: string) => `tmax/schedule/${encodeURIComponent(email.toLowerCase())}/`;
const demandPrefix = (companyId: string) => `tmax/demands/${companyId}/`;
const runPrefix = (companyId: string) => `tmax/assignment-runs/${companyId}/`;

/* ── Bedarf ─────────────────────────────────────────────────────── */
export async function listDemands(companyId: string): Promise<StaffingDemand[]> {
  const all = await listJson<StaffingDemand>(demandPrefix(companyId));
  return all.sort((a, b) => a.siteName.localeCompare(b.siteName));
}
export async function saveDemand(demand: StaffingDemand): Promise<void> {
  await putJson(`${demandPrefix(demand.companyId)}${demand.id}.json`, demand);
}
export async function removeDemand(companyId: string, id: string): Promise<void> {
  await deleteJson(`${demandPrefix(companyId)}${id}.json`);
}

/* ── Zeit-Hilfen ────────────────────────────────────────────────── */
export function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}
export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let cur = from;
  while (cur <= to && out.length < 62) {
    out.push(cur);
    cur = addDays(cur, 1);
  }
  return out;
}
const DAY = 24 * 60;
/** Beginn und Ende in Minuten ab Mitternacht des Einsatz-Tages. Liegt das Ende nicht nach dem Beginn, läuft der Einsatz in den nächsten Tag. */
export function spanOf(e: { startTime: string; endTime?: string }): [number, number] {
  const from = minutesOf(e.startTime);
  if (!e.endTime) return [from, from];
  const to = minutesOf(e.endTime);
  return [from, to > from ? to : to + DAY];
}
/** Arbeitszeit eines Einsatzes ohne die gesetzliche Pause: 08:00 bis 18:30 sind 9:45 Stunden, nicht 10:30. */
export function workMinutes(e: { startTime: string; endTime?: string }, country: Country = "DE"): number {
  const [from, to] = spanOf(e);
  const span = to - from;
  for (const pause of [0, ...RULES[country].breaks.map(([, p]) => p).sort((a, b) => a - b)]) if (breakFor(span - pause, country) <= pause) return span - pause;
  return span;
}
const hm = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
const num = (n: number) => String(n).replace(".", ",");

export type PersonData = {
  user: { name: string; email: string; qualifications?: string[] };
  entries: ScheduleEntry[];
  absences: Absence[];
  availability: Awaited<ReturnType<typeof getAvailabilityV2>>;
  exceptions: Awaited<ReturnType<typeof listExceptions>>;
};

export async function loadPeople(company: Company): Promise<PersonData[]> {
  const members = await companyMembers(company.id);
  const owner = await import("./auth").then((m) => m.findUser(company.ownerEmail));
  const users: { name: string; email: string; qualifications?: string[] }[] = [
    ...(owner ? [{ name: owner.name, email: owner.email, qualifications: owner.qualifications }] : []),
    ...members
      .filter((m) => m.email.toLowerCase() !== company.ownerEmail && m.memberRole !== "client")
      .map((m) => ({ name: m.name, email: m.email, qualifications: m.qualifications })),
  ];
  const absences = await listJson<Absence>(absencePrefix(company.id));
  const out: PersonData[] = [];
  for (const u of users) out.push(await dataOf(company.id, u, absences));
  return out;
}

async function dataOf(companyId: string, user: PersonData["user"], absences: Absence[]): Promise<PersonData> {
  const [entries, availability, exceptions] = await Promise.all([entriesAt(companyId, user.email), getAvailabilityV2(companyId, user.email), listExceptions(companyId, user.email)]);
  return { user, entries, absences: absences.filter((a) => a.userEmail.toLowerCase() === user.email.toLowerCase()), availability, exceptions };
}

/** Nur eine Person: beim Planen von Hand zählt nicht das ganze Team. */
export async function loadPerson(companyId: string, user: PersonData["user"]): Promise<PersonData> {
  return dataOf(companyId, { name: user.name, email: user.email, qualifications: user.qualifications }, await listJson<Absence>(absencePrefix(companyId)));
}

/* ── Konflikt-Engine v2 (strukturiert, Plan Phase 2) ────────────── */
export type Conflict = {
  type: "absence" | "availability" | "double" | "rest" | "day-cap" | "week-cap" | "undercovered";
  severity: "block" | "warn";
  message: string;
  /** Die Werte einzeln, damit die Apps den Satz in ihrer Sprache schreiben. */
  absence?: Absence["kind"];
  /** Uhrzeiten: der andere Einsatz oder die Fenster, in denen die Person kann. */
  time?: string;
  site?: string;
  /** Ruhezeit: was bliebe („8:00") und was nötig ist, dazu ob davor oder danach. Bei Stunden je Tag und Woche die Grenze. */
  have?: string;
  need?: number;
  side?: "before" | "after";
};

export function entryConflicts(
  person: PersonData,
  candidate: { date: string; startTime: string; endTime?: string },
  settings: PlanningSettings,
  extraEntries: ScheduleEntry[] = [],
): Conflict[] {
  const conflicts: Conflict[] = [];
  const name = person.user.name.split(" ")[0];
  const all = [...person.entries, ...extraEntries];
  const country: Country = settings.country || "DE";
  const [from, to] = spanOf(candidate);

  const absence = approvedAbsenceOn(person.absences, person.user.email, candidate.date);
  if (absence) {
    conflicts.push({
      type: "absence",
      severity: "block",
      // Krankheit steht nicht im Satz, er kann auch bei Nello landen. Die Apps lesen `absence`.
      message: `${name} ist an dem Tag abwesend${absence.kind === "urlaub" ? " (Urlaub)" : ""}.`,
      absence: absence.kind,
    });
  }
  const windows = windowsForDate(person.availability, person.exceptions, candidate.date);
  if (!withinWindows(windows, candidate.startTime, candidate.endTime)) {
    conflicts.push({
      type: "availability",
      severity: "block",
      message:
        windows === null
          ? `${name} hat keine Verfügbarkeit hinterlegt — nur manuell mit Warnung einteilbar.`
          : `${name} ist in diesem Zeitfenster nicht verfügbar.`,
      ...(windows && windows !== "off" && windows.length ? { time: windows.map((w) => `${w.from}–${w.to}`).join(", ") } : {}),
    });
  }
  // Der Tag davor und danach zählt mit: eine Nachtschicht reicht in den nächsten Tag hinein.
  const before = addDays(candidate.date, -1), after = addDays(candidate.date, 1);
  const near = all
    .filter((e) => e.date === candidate.date || e.date === before || e.date === after)
    .map((e) => {
      const shift = e.date === before ? -DAY : e.date === after ? DAY : 0;
      const [a, b] = spanOf(e);
      return { e, from: a + shift, to: b + shift };
    });
  const clash = near.find((n) => n.e.endTime && from < n.to && n.from < to);
  if (clash) {
    conflicts.push({
      type: "double",
      severity: "block",
      message: `${name} hat dann schon einen Einsatz (${clash.e.startTime}–${clash.e.endTime} Uhr).`,
      time: `${clash.e.startTime}–${clash.e.endTime}`,
      site: clash.e.label || clash.e.title,
    });
  }
  // Ruhezeit: Ende am Vortag → dieser Beginn; dieses Ende → Beginn am nächsten Tag.
  const ended = near.filter((n) => n.e.date === before && n.e.endTime).map((n) => n.to);
  const restBefore = ended.length ? from - Math.max(...ended) : Infinity;
  if (restBefore >= 0 && restBefore < settings.restHours * 60) {
    conflicts.push({
      type: "rest",
      severity: "block",
      message: `Ruhezeit zu kurz: ${hm(restBefore)} Std. statt ${num(settings.restHours)} Std.`,
      have: hm(restBefore),
      need: settings.restHours,
      side: "before",
    });
  }
  const starts = near.filter((n) => n.e.date === after).map((n) => n.from);
  const restAfter = starts.length && candidate.endTime ? Math.min(...starts) - to : Infinity;
  if (restAfter >= 0 && restAfter < settings.restHours * 60) {
    conflicts.push({
      type: "rest",
      severity: "block",
      message: `Ruhezeit danach zu kurz: ${hm(restAfter)} Std. statt ${num(settings.restHours)} Std.`,
      have: hm(restAfter),
      need: settings.restHours,
      side: "after",
    });
  }
  // Tages- und Wochenstunden, ohne die gesetzlichen Pausen. Die Grenze je Tag kommt aus dem Land der Firma (lib/region, RULES).
  const work = (list: { startTime: string; endTime?: string }[]) => list.reduce((sum, e) => sum + workMinutes(e, country), 0);
  const dayMax = RULES[country].dayMax;
  const dayMinutes = work(all.filter((e) => e.date === candidate.date)) + workMinutes(candidate, country);
  if (dayMinutes > dayMax * 60) {
    conflicts.push({ type: "day-cap", severity: "block", message: `${name} käme über ${num(dayMax)} Stunden an dem Tag.`, have: hm(dayMinutes), need: dayMax });
  } else if (dayMinutes > 8 * 60) {
    conflicts.push({ type: "day-cap", severity: "warn", message: `${name} käme über 8 Stunden an dem Tag.`, have: hm(dayMinutes), need: 8 });
  }
  const weekStart = addDays(candidate.date, -weekdayOf(candidate.date));
  const weekMinutes = work(all.filter((e) => e.date >= weekStart && e.date <= addDays(weekStart, 6))) + workMinutes(candidate, country);
  if (weekMinutes > settings.weeklyCapHours * 60) {
    conflicts.push({
      type: "week-cap",
      severity: "block",
      message: `${name} käme über das Wochenziel von ${num(settings.weeklyCapHours)} Stunden.`,
      have: hm(weekMinutes),
      need: settings.weeklyCapHours,
    });
  }
  return conflicts;
}

/* ── Hinweise vor dem Speichern (Planen von Hand) ───────────────── */
/**
 * Was die Leitung wissen muss, bevor sie von Hand einplant (Prüfung 31.12.2026, 18.5 und 19.1): Urlaub, Verfügbarkeit, Doppeltes,
 * Ruhezeit, Stunden am Tag und in der Woche. Die Leitung entscheidet, gesperrt wird nichts.
 */
export type PlanHint = Omit<Conflict, "type" | "severity"> & { type: Conflict["type"] | "asked"; hard: boolean; date: string };

export function planHints(
  person: PersonData,
  slots: { date: string; startTime: string; endTime?: string }[],
  settings: PlanningSettings,
  /** Beim Ändern zählt der alte Stand des Einsatzes nicht mit. */
  skipId?: string,
): PlanHint[] {
  const base: PersonData = skipId ? { ...person, entries: person.entries.filter((e) => e.id !== skipId) } : person;
  const name = base.user.name, first = name.split(" ")[0];
  const out: PlanHint[] = [];
  const added: ScheduleEntry[] = [];
  for (const s of slots) {
    // „31. Dezember", mittags gerechnet, damit keine Zeitzone den Tag verschiebt.
    const on = new Date(`${s.date}T12:00:00Z`).toLocaleDateString("de-DE", { day: "numeric", month: "long", timeZone: "UTC" });
    const say = (c: Conflict): string => {
      switch (c.type) {
        case "absence": return `${name} ist am ${on} genehmigt abwesend${c.absence === "urlaub" ? " (Urlaub)" : ""}.`;
        case "availability": return c.time ? `${name} ist am ${on} nur ${c.time.replaceAll(", ", " und ")} Uhr verfügbar.` : `${name} ist am ${on} als nicht verfügbar eingetragen.`;
        case "double": return `${first} hat am ${on} schon einen Einsatz (${c.time} Uhr${c.site ? `, ${c.site}` : ""}).`;
        case "rest": return `${first} hat ${c.side === "after" ? "nach" : "vor"} dem Einsatz am ${on} nur ${c.have} Std. Ruhe, nötig sind ${num(c.need || 0)}.`;
        case "day-cap": return `${first} käme am ${on} über ${num(c.need || 0)} Stunden.`;
        case "week-cap": return `${first} käme in der Woche vom ${on} über ${num(c.need || 0)} Stunden.`;
        default: return c.message;
      }
    };
    for (const c of entryConflicts(base, s, settings, added)) {
      // Nichts hinterlegt ist beim Planen von Hand kein Hinweis, und „über 8 Stunden" ist erlaubt.
      if (c.type === "availability" && windowsForDate(base.availability, base.exceptions, s.date) === null) continue;
      if (c.severity === "warn") continue;
      const { type, severity, ...rest } = c;
      void severity;
      out.push({ ...rest, type, hard: type !== "availability" && type !== "week-cap", date: s.date, message: say(c) });
    }
    // Ein offener Antrag ist noch keine Abwesenheit, die Leitung soll ihn trotzdem kennen.
    const asked = base.absences.find((a) => a.status === "beantragt" && a.from <= s.date && s.date <= a.to);
    if (asked) out.push({ type: "asked", hard: false, date: s.date, absence: asked.kind, message: `${first} hat für den ${on} ${asked.kind === "urlaub" ? "Urlaub" : "eine Abwesenheit"} beantragt.` });
    added.push({ id: `neu-${s.date}`, userEmail: base.user.email, date: s.date, startTime: s.startTime, endTime: s.endTime, title: "", createdAt: "" });
  }
  return out;
}

/** Die Hinweise als Sätze, jeder einmal: für das Web und ältere App-Stände. */
export function hintLines(hints: PlanHint[]): string[] {
  return [...new Set(hints.map((h) => h.message))];
}

/* ── Slots + Scoring ────────────────────────────────────────────── */
export type Slot = {
  demandId?: string;
  entryId?: string;
  date: string;
  startTime: string;
  endTime?: string;
  siteName?: string;
  qualification?: string;
};

export function scoreCandidates(
  slot: Slot,
  people: PersonData[],
  settings: PlanningSettings,
  assignedSoFar: Map<string, ScheduleEntry[]>,
  /** Autopilot: ohne hinterlegte Zeiten trotzdem fragen, Leitung zuletzt, Ortskenntnis zählt. */
  opts: { allowUnknown?: boolean; lastResort?: string; knows?: boolean; limit?: number } = {},
): { email: string; name: string; score: number; reasons: string[] }[] {
  const duration = workMinutes(slot, settings.country);
  const weekStart = addDays(slot.date, -weekdayOf(slot.date));
  const weekMinutesOf = (p: PersonData) =>
    [...p.entries, ...(assignedSoFar.get(p.user.email.toLowerCase()) || [])]
      .filter((e) => e.date >= weekStart && e.date <= addDays(weekStart, 6) && e.endTime)
      .reduce((sum, e) => sum + workMinutes(e, settings.country), 0);
  const teamWeek = people.map(weekMinutesOf);
  const teamMean = teamWeek.length ? teamWeek.reduce((a, b) => a + b, 0) / teamWeek.length : 0;

  const scored: { email: string; name: string; score: number; reasons: string[] }[] = [];
  for (const p of people) {
    const extra = assignedSoFar.get(p.user.email.toLowerCase()) || [];
    const unknown = Boolean(opts.allowUnknown) && windowsForDate(p.availability, p.exceptions, slot.date) === null;
    const conflicts = entryConflicts(p, slot, settings, extra).filter((c) => !(unknown && c.type === "availability"));
    if (conflicts.some((c) => c.severity === "block")) continue;
    let score = 0;
    const reasons: string[] = [];
    if (opts.knows) {
      const visits = p.entries.filter((e) => e.date < slot.date && slot.siteName && (e.label || e.title).toLowerCase() === slot.siteName.toLowerCase()).length;
      if (visits) {
        score += visits > 3 ? 3 : 2;
        reasons.push("Kennt das Objekt");
      }
      if (p.entries.some((e) => e.date === slot.date)) score += 1;
      else if (!unknown) reasons.push("An dem Tag frei");
    }
    if (opts.lastResort && p.user.email.toLowerCase() === opts.lastResort.toLowerCase()) score -= 6;
    const quals = (p.user.qualifications || []).map((q) => q.toLowerCase());
    if (slot.siteName && quals.includes(slot.siteName.toLowerCase())) {
      score += 3;
      reasons.push("Objekt passt");
    }
    if (slot.qualification && quals.includes(slot.qualification.toLowerCase())) {
      score += 2;
      reasons.push(`Bereich: ${slot.qualification}`);
    }
    const windows = windowsForDate(p.availability, p.exceptions, slot.date);
    if (windows && windows !== "off" && withinWindows(windows, slot.startTime, slot.endTime)) {
      score += 2;
      reasons.push("Im Wunsch-Fenster");
    }
    // Pensum (Stefan, 20:28 Uhr): Wer sein Monats-Ziel noch nicht
    // erreicht hat, wird bevorzugt; wer drüber ist, rutscht nach hinten
    // (bleibt aber Ersatz, wenn sonst niemand kann).
    const target = p.availability?.monthlyTarget;
    if (target && target > 0) {
      const month = slot.date.slice(0, 7);
      const count = [...p.entries, ...extra].filter((e) => e.date.startsWith(month)).length;
      if (count < target) {
        score += 2;
        reasons.push(`Pensum offen (${count}/${target})`);
      } else {
        score -= 4;
        reasons.push(`Pensum erreicht (${count}/${target})`);
      }
    }
    if (p.availability?.undesiredWeekdays?.includes(weekdayOf(slot.date))) {
      score -= 2;
      reasons.push("Tag ist „lieber nicht\"");
    }
    const deviationH = Math.abs(weekMinutesOf(p) + duration - teamMean) / 60;
    if (deviationH >= 1) {
      const penalty = Math.min(3, Math.floor(deviationH));
      score -= penalty;
      if (weekMinutesOf(p) + duration < teamMean) reasons.push("Noch unter dem Team-Schnitt");
    }
    const prevWeekSame = p.entries.some(
      (e) =>
        e.date >= addDays(slot.date, -13) &&
        e.date < slot.date &&
        (e.label || e.title) === slot.siteName &&
        e.startTime === slot.startTime,
    );
    if (prevWeekSame) {
      score += 1;
      reasons.push("Wie letzte Woche");
    }
    if (conflicts.some((c) => c.severity === "warn")) reasons.push("Hinweis: langer Tag");
    scored.push({ email: p.user.email, name: p.user.name, score, reasons });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, opts.limit || 3).map((s) => (s.reasons.length ? s : { ...s, reasons: ["An dem Tag frei"] }));
}

/* ── Läufe ──────────────────────────────────────────────────────── */
export async function listRuns(companyId: string): Promise<AssignmentRun[]> {
  const all = await listJson<AssignmentRun>(runPrefix(companyId));
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
export async function getRun(companyId: string, id: string): Promise<AssignmentRun | null> {
  return getJson<AssignmentRun>(`${runPrefix(companyId)}${id}.json`);
}
async function saveRun(run: AssignmentRun): Promise<void> {
  run.updatedAt = new Date().toISOString();
  const decided = run.proposals.filter((p) => p.status !== "vorgeschlagen").length;
  run.status =
    run.proposals.length > 0 && decided === run.proposals.length
      ? "abgeschlossen"
      : decided > 0
        ? "teilweise-bestaetigt"
        : "offen";
  await putJson(`${runPrefix(run.companyId)}${run.id}.json`, run);
}

export async function createRun(opts: {
  company: Company;
  from: string;
  to: string;
  trigger: AssignmentRun["trigger"];
  absenceId?: string;
  createdBy: string;
  /** Bei Krank-Re-Solve: nur diese Einsätze (Pinning des Rests). */
  onlyEntries?: ScheduleEntry[];
}): Promise<AssignmentRun> {
  const settings = planningSettings(opts.company);
  const people = await loadPeople(opts.company);
  const demands = (await listDemands(opts.company.id)).filter((d) => d.active);
  const slots: Slot[] = [];
  const assignedSoFar = new Map<string, ScheduleEntry[]>();

  if (opts.onlyEntries) {
    for (const e of opts.onlyEntries) {
      slots.push({
        entryId: e.id,
        date: e.date,
        startTime: e.startTime,
        endTime: e.endTime,
        siteName: e.label || e.title,
      });
    }
  } else {
    const allEntries = people.flatMap((p) => p.entries);
    for (const date of datesBetween(opts.from, opts.to)) {
      for (const d of demands) {
        if (date < d.validFrom || (d.validTo && date > d.validTo)) continue;
        if (!d.weekdays.includes(weekdayOf(date))) continue;
        const filled = allEntries.filter(
          (e) =>
            e.date === date &&
            (e.demandId === d.id ||
              ((e.label || e.title) === d.siteName && e.startTime === d.startTime)),
        ).length;
        for (let i = filled; i < d.headcount; i++) {
          slots.push({
            demandId: d.id,
            date,
            startTime: d.startTime,
            endTime: d.endTime,
            siteName: d.siteName,
            qualification: d.qualification,
          });
        }
      }
      // Durch Abwesenheit frei gewordene Einsätze als Slots.
      for (const p of people) {
        const absence = approvedAbsenceOn(p.absences, p.user.email, date);
        if (!absence) continue;
        for (const e of p.entries.filter((x) => x.date === date)) {
          if (slots.some((s) => s.entryId === e.id)) continue;
          slots.push({
            entryId: e.id,
            date,
            startTime: e.startTime,
            endTime: e.endTime,
            siteName: e.label || e.title,
          });
        }
      }
    }
  }

  const proposals: AssignmentProposal[] = slots.map((slot) => {
    const candidates = scoreCandidates(slot, people, settings, assignedSoFar);
    // Greedy-Pinning innerhalb des Laufs: Der Top-Kandidat gilt für
    // Folge-Slots als vorläufig belegt (Fairness + keine Doppelung).
    const top = candidates[0];
    if (top) {
      const key = top.email.toLowerCase();
      const list = assignedSoFar.get(key) || [];
      list.push({
        id: `run-${slot.date}-${slot.startTime}`,
        userEmail: top.email,
        date: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        title: slot.siteName || "Einsatz",
        createdAt: new Date().toISOString(),
      });
      assignedSoFar.set(key, list);
    }
    return {
      id: randomUUID(),
      demandId: slot.demandId,
      entryId: slot.entryId,
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      siteName: slot.siteName,
      candidates,
      status: "vorgeschlagen" as const,
    };
  });

  const run: AssignmentRun = {
    id: randomUUID(),
    companyId: opts.company.id,
    from: opts.from,
    to: opts.to,
    trigger: opts.trigger,
    absenceId: opts.absenceId,
    status: "offen",
    proposals,
    createdBy: opts.createdBy,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await saveRun(run);
  return run;
}

/** Krank-Re-Solve: betroffene Einsätze einer Abwesenheit als Lauf. */
export async function createAbsenceRun(
  company: Company,
  absence: Absence,
  createdBy: string,
): Promise<AssignmentRun | null> {
  const today = berlinDateStr(new Date());
  const from = absence.from < today ? today : absence.from;
  if (from > absence.to) return null;
  const entries = (
    await entriesAt(company.id, absence.userEmail)
  ).filter((e) => e.date >= from && e.date <= absence.to);
  if (!entries.length) return null;
  return createRun({
    company,
    from,
    to: absence.to,
    trigger: "absence",
    absenceId: absence.id,
    createdBy,
    onlyEntries: entries,
  });
}

export async function decideProposal(opts: {
  company: Company;
  runId: string;
  proposalId: string;
  decision: "bestaetigt" | "abgelehnt" | "offen-geblieben";
  chosenEmail?: string;
  decidedBy: string;
}): Promise<AssignmentRun | null> {
  const run = await getRun(opts.company.id, opts.runId);
  if (!run) return null;
  const proposal = run.proposals.find((p) => p.id === opts.proposalId);
  if (!proposal || proposal.status !== "vorgeschlagen") return run;

  if (opts.decision === "bestaetigt") {
    const email = (opts.chosenEmail || proposal.candidates[0]?.email || "").toLowerCase();
    const candidate = proposal.candidates.find((c) => c.email.toLowerCase() === email);
    if (!candidate) return run;
    if (proposal.entryId) {
      // Bestehenden Einsatz umhängen (Cover-Muster): Datei wandert.
      const people = await loadPeople(opts.company);
      const owner = people.find((p) =>
        p.entries.some((e) => e.id === proposal.entryId),
      );
      const entry = owner?.entries.find((e) => e.id === proposal.entryId);
      if (entry) {
        await deleteJson(`${schedulePrefix(entry.userEmail)}${entry.id}.json`);
        await putJson(`${schedulePrefix(email)}${entry.id}.json`, {
          ...entry,
          companyId: opts.company.id,
          userEmail: email,
          assignedBy: opts.decidedBy,
        });
      }
    } else {
      const entry: ScheduleEntry = {
        id: randomUUID(),
        userEmail: email,
        companyId: opts.company.id,
        date: proposal.date,
        startTime: proposal.startTime,
        endTime: proposal.endTime,
        title: proposal.siteName || "Einsatz",
        label: proposal.siteName,
        demandId: proposal.demandId,
        assignedBy: opts.decidedBy,
        createdAt: new Date().toISOString(),
      };
      await putJson(`${schedulePrefix(email)}${entry.id}.json`, entry);
    }
    proposal.chosenEmail = email;
    await notifyUser({
      userEmail: email,
      companyId: opts.company.id,
      kind: "assignment",
      plan: { date: proposal.date, startTime: proposal.startTime, endTime: proposal.endTime, place: proposal.siteName, change: "neu" },
      title: "Neuer Einsatz für dich",
      body: `${proposal.siteName || "Einsatz"} am ${new Date(`${proposal.date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" })} ab ${proposal.startTime} Uhr — schau in deinen Plan.`,
    }).catch(() => undefined);
  }
  proposal.status = opts.decision;
  proposal.decidedBy = opts.decidedBy;
  proposal.decidedAt = new Date().toISOString();
  await saveRun(run);
  return run;
}

/**
 * Auto-Anwendung (Ultra, Stefan 20:28 Uhr): Der Plan entsteht OHNE
 * Admin-Handgriff — jeder offene Vorschlag mit Kandidaten wird mit dem
 * bestbewerteten Kandidaten bestätigt (bucht + benachrichtigt die
 * Person über decideProposal). Vorschläge ganz ohne Kandidaten bleiben
 * ehrlich offen. Der Admin (Inhaber) bekommt eine Sammel-Meldung.
 */
export async function autoApplyRun(opts: {
  company: Company;
  runId: string;
  decidedBy: string;
}): Promise<{ run: AssignmentRun; booked: number; open: number } | null> {
  let run = await getRun(opts.company.id, opts.runId);
  if (!run) return null;
  let booked = 0;
  for (const proposal of run.proposals) {
    if (proposal.status !== "vorgeschlagen" || proposal.candidates.length === 0) continue;
    const updated = await decideProposal({
      company: opts.company,
      runId: opts.runId,
      proposalId: proposal.id,
      decision: "bestaetigt",
      decidedBy: opts.decidedBy,
    });
    if (updated) run = updated;
    booked += 1;
  }
  const open = run.proposals.filter(
    (p) => p.status === "vorgeschlagen",
  ).length;
  if (booked > 0 || run.trigger === "absence") {
    await notifyUser({
      userEmail: opts.company.ownerEmail,
      companyId: opts.company.id,
      kind: "assignment",
      title:
        run.trigger === "absence"
          ? "Ausfall-Ersatz automatisch eingeteilt"
          : "Auto-Einteilung: Plan erstellt",
      body:
        `${booked} Einsatz${booked === 1 ? "" : "e"} automatisch besetzt` +
        (open > 0 ? `, ${open} ohne verfügbare Person offen` : "") +
        ` (${run.from} – ${run.to}).`,
    }).catch(() => undefined);
  }
  return { run, booked, open };
}

/** Firmen-Kontext eines Nutzers für die Routen. */
export async function companyFor(user: StoredUser) {
  return companyOfUser(user);
}
