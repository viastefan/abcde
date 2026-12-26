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
 * 11 h), Tages-Maximum 10 h, Wochen-Cap (Standard 48 h), fehlende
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
function overlaps(aS: string, aE: string, bS: string, bE: string): boolean {
  return aS < bE && bS < aE;
}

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
  for (const u of users) {
    out.push({
      user: u,
      entries: await entriesAt(company.id, u.email),
      absences: absences.filter((a) => a.userEmail.toLowerCase() === u.email.toLowerCase()),
      availability: await getAvailabilityV2(company.id, u.email),
      exceptions: await listExceptions(company.id, u.email),
    });
  }
  return out;
}

/* ── Konflikt-Engine v2 (strukturiert, Plan Phase 2) ────────────── */
export type Conflict = {
  type: "absence" | "availability" | "double" | "rest" | "day-cap" | "week-cap" | "undercovered";
  severity: "block" | "warn";
  message: string;
};

export function entryConflicts(
  person: PersonData,
  candidate: { date: string; startTime: string; endTime?: string },
  settings: PlanningSettings,
  extraEntries: ScheduleEntry[] = [],
): Conflict[] {
  const conflicts: Conflict[] = [];
  const name = person.user.name.split(" ")[0];
  const end = candidate.endTime || candidate.startTime;
  const all = [...person.entries, ...extraEntries];

  const absence = approvedAbsenceOn(person.absences, person.user.email, candidate.date);
  if (absence) {
    conflicts.push({
      type: "absence",
      severity: "block",
      message: `${name} ist an dem Tag abwesend (${absence.kind === "urlaub" ? "Urlaub" : absence.kind === "krank" ? "Krank" : "Sonstiges"}).`,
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
    });
  }
  for (const e of all) {
    if (e.date === candidate.date && e.endTime && overlaps(candidate.startTime, end, e.startTime, e.endTime)) {
      conflicts.push({
        type: "double",
        severity: "block",
        message: `${name} hat dann schon einen Einsatz (${e.startTime}–${e.endTime} Uhr).`,
      });
      break;
    }
  }
  // Ruhezeit: vorheriger Tag (Ende) → dieser Beginn; dieser Ende → nächster Tag.
  const prev = all
    .filter((e) => e.date === addDays(candidate.date, -1) && e.endTime)
    .sort((a, b) => (b.endTime || "").localeCompare(a.endTime || ""))[0];
  if (prev?.endTime) {
    const rest = 24 * 60 - minutesOf(prev.endTime) + minutesOf(candidate.startTime);
    if (rest < settings.restHours * 60) {
      conflicts.push({
        type: "rest",
        severity: "block",
        message: `Ruhezeit zu kurz: ${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, "0")} Std. statt ${settings.restHours} Std.`,
      });
    }
  }
  const next = all
    .filter((e) => e.date === addDays(candidate.date, 1))
    .sort((a, b) => a.startTime.localeCompare(b.startTime))[0];
  if (next && candidate.endTime) {
    const rest = 24 * 60 - minutesOf(candidate.endTime) + minutesOf(next.startTime);
    if (rest < settings.restHours * 60) {
      conflicts.push({
        type: "rest",
        severity: "block",
        message: `Ruhezeit danach zu kurz: ${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, "0")} Std. statt ${settings.restHours} Std.`,
      });
    }
  }
  // Tages- und Wochenstunden.
  const dayMinutes =
    all
      .filter((e) => e.date === candidate.date && e.endTime)
      .reduce((sum, e) => sum + (minutesOf(e.endTime!) - minutesOf(e.startTime)), 0) +
    (minutesOf(end) - minutesOf(candidate.startTime));
  if (dayMinutes > 10 * 60) {
    conflicts.push({ type: "day-cap", severity: "block", message: `${name} käme über 10 Stunden an dem Tag.` });
  } else if (dayMinutes > 8 * 60) {
    conflicts.push({ type: "day-cap", severity: "warn", message: `${name} käme über 8 Stunden an dem Tag.` });
  }
  const weekStart = addDays(candidate.date, -weekdayOf(candidate.date));
  const weekMinutes =
    all
      .filter((e) => e.date >= weekStart && e.date <= addDays(weekStart, 6) && e.endTime)
      .reduce((sum, e) => sum + (minutesOf(e.endTime!) - minutesOf(e.startTime)), 0) +
    (minutesOf(end) - minutesOf(candidate.startTime));
  if (weekMinutes > settings.weeklyCapHours * 60) {
    conflicts.push({
      type: "week-cap",
      severity: "block",
      message: `${name} käme über das Wochenziel von ${settings.weeklyCapHours} Stunden.`,
    });
  }
  return conflicts;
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
  const duration = minutesOf(slot.endTime || slot.startTime) - minutesOf(slot.startTime);
  const weekStart = addDays(slot.date, -weekdayOf(slot.date));
  const weekMinutesOf = (p: PersonData) =>
    [...p.entries, ...(assignedSoFar.get(p.user.email.toLowerCase()) || [])]
      .filter((e) => e.date >= weekStart && e.date <= addDays(weekStart, 6) && e.endTime)
      .reduce((sum, e) => sum + (minutesOf(e.endTime!) - minutesOf(e.startTime)), 0);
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
      body: `${proposal.siteName || "Einsatz"} am ${proposal.date} ab ${proposal.startTime} Uhr — schau in deinen Plan.`,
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
