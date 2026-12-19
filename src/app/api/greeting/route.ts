import { tasksFor } from "@/lib/task-index";
import { entriesAt, shiftsAt } from "@/lib/workdata";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfOwner, companyOfUser, adminCompanyOf } from "@/lib/company";
import { EVENING, GREETING_POOL_SIZE, pickGreeting, type GreetingFills, type GreetingGroup } from "@/lib/greetings";
import { berlinDateStr } from "@/lib/planist";
import { absencePrefix } from "@/lib/planning";
import { currentUser } from "@/lib/session";
import { listJson } from "@/lib/store";
import { normalizeTask } from "@/lib/normalize";
import { taskProgress, type Absence, type ScheduleEntry, type Shift, type Task } from "@/lib/types";

/**
 * Begrüßung (NEU, Ansage Stefan, 12.12.2026, 19:22 Uhr): Die
 * Dashboard-Begrüßung ist IMMER genau EIN kurzer Satz aus dem Pool
 * von 500 Sätzen in src/lib/greetings.ts — gruppiert nach Lage.
 * Diese Route erkennt die Lage aus den echten Daten (wie bisher:
 * erst Probleme, dann Team, dann der eigene Zustand, dann
 * Tageszeit/Wochentag) und zieht einen Satz aus der passenden
 * Gruppe. Der Client schickt die zuletzt gezeigte Begrüßung als
 * ?last= mit — sie wird ausgeschlossen, damit nie zweimal in Folge
 * derselbe Satz steht. Das 👋-Icon setzt die Home VOR den Satz.
 *
 * LÄNGEN-REGEL (Stefan, 12.12.2026, 14:14 Uhr): Die Headline läuft
 * auf höchstens ZWEI Zeilen — die Pool-Sätze sind entsprechend kurz.
 */

const shiftPrefix = (email: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`;
const schedulePrefix = (email: string) => `tmax/schedule/${encodeURIComponent(email.toLowerCase())}/`;

function berlinHour(): number {
  const s = new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    hour: "numeric",
    hour12: false,
  }).format(new Date());
  return parseInt(s, 10) % 24;
}
function berlinHHMM(): string {
  return new Date().toLocaleTimeString("de-DE", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    minute: "2-digit",
  });
}
function firstName(name: string): string {
  return (name || "").trim().split(/\s+/)[0] || name;
}

type Lage = { group: GreetingGroup; fills: Partial<GreetingFills>; kind: "problem" | "positiv" | "tageszeit" };

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(user.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });

  const avoid = new URL(req.url).searchParams.get("last");

  const today = berlinDateStr(new Date());
  const hour = berlinHour();
  const weekday = new Date(`${today}T12:00:00`).getDay(); // 0 So … 6 Sa
  const anrede =
    hour >= 5 && hour < 11
      ? "Guten Morgen"
      : hour >= 11 && hour < EVENING
        ? "Guten Tag"
        : hour >= EVENING && hour < 23
          ? "Guten Abend"
          : "Hallo";
  const company = await companyOfUser(me);
  const isOwner = Boolean(company && company.ownerEmail === me.email.toLowerCase());
  const ownedCompany = await adminCompanyOf(me);
  const isAdmin = Boolean(ownedCompany) && company?.id === ownedCompany?.id;

  const [myShifts, allTasksRaw, myEntriesAll] = await Promise.all([
    listJson<Shift>(shiftPrefix(me.email)),
    // Nur die eigene Firma und die eigenen Aufgaben, nicht die aller Firmen (19.12.2026).
    tasksFor({ companyIds: company ? [company.id] : [], email: me.email }),
    listJson<ScheduleEntry>(schedulePrefix(me.email)),
  ]);
  const myActive = myShifts.find((s) => s.status === "running" || s.status === "paused") || null;
  const myDoneToday = myShifts.some(
    // Ein Probelauf (ohne Objekt oder unter 15 Minuten) ist noch kein Arbeitstag.
    (s) => s.status === "done" && Boolean(s.label?.trim()) && berlinDateStr(new Date(s.startAt)) === today && new Date(s.endAt || s.startAt).getTime() - new Date(s.startAt).getTime() >= 15 * 60_000,
  );
  const allTasks = allTasksRaw.map(normalizeTask);
  const myTasks = allTasks.filter(
    (t) => t.forEmail === me.email.toLowerCase() && (!company || t.companyId === company.id),
  );
  const myOverdue = myTasks
    .filter((t) => t.date < today && !t.completedAt)
    .sort((a, b) => a.date.localeCompare(b.date));
  const myTodayTasks = myTasks.filter((t) => t.date === today);
  const myAreasTotal = myTodayTasks.reduce((s, t) => s + t.areas.length, 0);
  const myAreasDone = myTodayTasks.reduce((s, t) => s + t.areas.filter((a) => a.done).length, 0);
  const myAllDone = myTodayTasks.length > 0 && myTodayTasks.every((t) => taskProgress(t).complete);

  // Nächster eigener Einsatz heute (für die Start-Gruppe).
  const nowHHMM = berlinHHMM();
  const siteByPlanId = new Map<string, string>();
  for (const t of allTasks) {
    if (t.planId && t.date === today && t.siteName) siteByPlanId.set(t.planId, t.siteName);
  }
  const myUpcoming = myEntriesAll
    .filter((e) => e.date === today && e.startTime > nowHHMM)
    .sort((a, b) => a.startTime.localeCompare(b.startTime))[0];

  let lage: Lage | null = null;

  if (company && isAdmin) {
    const members = await companyMembers(company.id);
    const people = [
      { name: me.name, email: me.email },
      ...members
        .filter((m) => m.email.toLowerCase() !== me.email.toLowerCase())
        .map((m) => ({ name: m.name, email: m.email })),
    ];
    const absences = (await listJson<Absence>(absencePrefix(company.id))).filter(
      (a) => a.status !== "abgelehnt" && a.from <= today && a.to >= today,
    );
    const sick = absences.filter((a) => a.kind === "krank");
    const absentEmails = new Set(absences.map((a) => a.userEmail.toLowerCase()));

    // Unbesetzte Schichten: heutige Einsätze abwesender Personen.
    const planSiteByPlanId = new Map<string, string>();
    for (const t of allTasks) {
      if (t.companyId === company.id && t.planId && t.date === today) {
        planSiteByPlanId.set(t.planId, t.siteName || t.title);
      }
    }
    const unstaffed: { name: string; startTime: string }[] = [];
    // Anwesenheit je ZEITPUNKT (Stefan, 20:32 Uhr) — exakt die
    // verbindliche Logik der Team-heute-Kachel (Admin-Overview):
    // „da" ist, wessen Schicht läuft; erwartet wird nur, wer aktiv
    // ist oder dessen frühester Einsatz heute schon begonnen hat.
    // Die Teamgröße ist NICHT mehr der Nenner des Begrüßungssatzes.
    let present = 0;
    let expectedNow = 0;
    // PERFORMANCE (Stefan, 23:04 Uhr): Personen-Schleife parallel —
    // vorher 2 serielle Blob-Listen je Person (Begrüßung ~4,9 s).
    const perPerson = await Promise.all(
      people.map(async (p) => {
        const [entriesAll, shifts] = await Promise.all([
          entriesAt(company.id, p.email),
          shiftsAt(company.id, p.email),
        ]);
        return { p, entries: entriesAll.filter((e) => e.date === today), shifts };
      }),
    );
    for (const { p, entries, shifts } of perPerson) {
      if (absentEmails.has(p.email.toLowerCase())) {
        for (const e of entries) {
          unstaffed.push({
            name: (e.planId && planSiteByPlanId.get(e.planId)) || e.label || e.title,
            startTime: e.startTime,
          });
        }
      }
      const active = shifts.some((s) => s.status === "running" || s.status === "paused");
      if (active) present += 1;
      const starts = entries.map((e) => e.startTime).filter(Boolean).sort();
      if (active || (starts.length > 0 && starts[0] <= nowHHMM)) expectedNow += 1;
    }
    unstaffed.sort((a, b) => a.startTime.localeCompare(b.startTime));

    const companyOverdue = allTasks
      .filter((t) => t.companyId === company.id && t.date < today && !t.completedAt)
      .sort((a, b) => a.date.localeCompare(b.date));

    // ── Probleme zuerst (konstruktiv formulierte Pool-Sätze) ──────
    if (sick.length > 0 && unstaffed.length > 0) {
      lage = {
        group: "problem",
        kind: "problem",
        fills: { name: firstName(sick[0].userName), ort: unstaffed[0].name, zeit: unstaffed[0].startTime },
      };
    } else if (sick.length > 0) {
      lage = { group: "problem", kind: "problem", fills: { name: firstName(sick[0].userName) } };
    } else if (unstaffed.length > 0) {
      lage = {
        group: "problem",
        kind: "problem",
        fills: { ort: unstaffed[0].name, zeit: unstaffed[0].startTime },
      };
    } else if (companyOverdue.length > 1) {
      lage = { group: "problem", kind: "problem", fills: { x: companyOverdue.length } };
    } else if (companyOverdue.length === 1) {
      const t = companyOverdue[0];
      lage = { group: "problem", kind: "problem", fills: { ort: t.siteName || t.title } };
    } else if (present > 0 && present === expectedNow && people.length > 1) {
      lage = { group: "team-voll", kind: "positiv", fills: {} };
    } else if (present > 0 && people.length > 1) {
      lage = { group: "team-teil", kind: "positiv", fills: { x: present, y: expectedNow } };
    }
  }

  // ── Eigene offene Aufgabe von gestern ────────────────────────────
  if (!lage && myOverdue.length > 0) {
    const t = myOverdue[0];
    lage = { group: "problem", kind: "problem", fills: { ort: t.siteName || t.title } };
  }

  // ── Eigener Zustand ──────────────────────────────────────────────
  if (!lage && myActive?.status === "paused") {
    lage = { group: "pause", kind: "positiv", fills: {} };
  } else if (!lage && myActive?.status === "running") {
    const group: GreetingGroup =
      hour >= 23 || hour < 5 ? "nacht" : hour < 11 ? "morgen-laeuft" : hour < EVENING ? "tag-laeuft" : "abend-laeuft";
    lage = { group, kind: "positiv", fills: { zeit: timeLabel(myActive.startAt) } };
  } else if (!lage && myDoneToday && !myUpcoming) {
    lage = { group: "feierabend", kind: "positiv", fills: {} };
  } else if (!lage && myAllDone) {
    lage = { group: "erledigt", kind: "positiv", fills: {} };
  } else if (!lage && myAreasTotal > 0 && myAreasDone > 0) {
    lage = { group: "fortschritt", kind: "positiv", fills: { x: myAreasDone, y: myAreasTotal } };
  } else if (!lage && myUpcoming) {
    lage = {
      group: "morgen-start",
      kind: "positiv",
      fills: {
        zeit: myUpcoming.startTime,
        ort: (myUpcoming.planId && siteByPlanId.get(myUpcoming.planId)) || myUpcoming.label || myUpcoming.title,
      },
    };
  }

  // ── Wochentag / Tageszeit ────────────────────────────────────────
  if (!lage) {
    if (weekday === 1 && hour < 11) {
      lage = { group: "montag", kind: "tageszeit", fills: {} };
    } else if (weekday === 5 && hour >= 14) {
      lage = { group: "wochenende", kind: "tageszeit", fills: {} };
    } else if (weekday === 0 || weekday === 6) {
      lage = { group: "wochenende", kind: "tageszeit", fills: {} };
    } else if (hour >= 22 || hour < 5) {
      lage = { group: "nacht", kind: "tageszeit", fills: {} };
    } else if (hour < 11) {
      lage = { group: "morgen", kind: "tageszeit", fills: {} };
    } else if (hour < EVENING) {
      lage = { group: "tag", kind: "tageszeit", fills: {} };
    } else {
      lage = { group: "abend", kind: "tageszeit", fills: {} };
    }
  }

  const fills: GreetingFills = { anrede, ...lage.fills };
  const picked = pickGreeting(lage.group, fills, avoid ? avoid.replace(new RegExp(`^(Guten \\S+|Hallo) ${firstName(me.name).replace(/[^\p{L}\p{N}-]/gu, ".")}(?=[,.!])`, "u"), "$1") : avoid, me.email.toLowerCase(), { hour, weekday, open: myTodayTasks.length > 0 && !myAllDone, ...(lage.kind === "tageszeit" ? { worked: myDoneToday || Boolean(myActive) } : {}) });

  // Oben steht immer der Name (Stefan, 16.12.2026): „Guten Morgen Stefan, …".
  const vorname = firstName(me.name);
  const start = /^(Guten Morgen|Guten Tag|Guten Abend|Hallo)(?=[,.!])/;
  const text = !vorname || picked.text.includes(vorname)
    ? picked.text
    : start.test(picked.text)
      ? picked.text.replace(start, `$1 ${vorname}`)
      : `${anrede} ${vorname}, ${picked.text}`;

  return NextResponse.json({
    text,
    kind: lage.kind,
    group: lage.group,
    template: picked.index,
    poolSize: GREETING_POOL_SIZE,
    salutation: anrede,
    isOwner,
    isAdmin,
    company: company ? { name: company.name } : null,
  });
}
