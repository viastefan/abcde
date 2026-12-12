import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfOwner, companyOfUser } from "@/lib/company";
import { berlinDateStr } from "@/lib/planist";
import { absencePrefix } from "@/lib/planning";
import { currentUser } from "@/lib/session";
import { listJson } from "@/lib/store";
import { normalizeTask } from "@/lib/normalize";
import { taskProgress, type Absence, type ScheduleEntry, type Shift, type Task } from "@/lib/types";

/**
 * Dynamische Begrüßung (Ansage Stefan, 11.12.2026): Der Satz auf der
 * Startseite kommt LIVE aus dem Backend und meldet, was heute wirklich
 * los ist — erst Probleme (Krankmeldung, unbesetzte Schicht,
 * Überfälliges), dann Positives (Schicht läuft, alles erledigt, Team
 * da), sonst der Tageszeit-Satz. Template-Pool: exakt 20 Sätze,
 * Auswahl deterministisch nach Tageszeit (Europe/Berlin) + echtem
 * App-Zustand, Füllwerte aus den echten Daten.
 *
 * Anrede-Regel (Stefan, 11.12.2026): VOR dem situativen Satz steht
 * IMMER zuerst die Tageszeit-Anrede („Guten Morgen" / „Guten Tag" /
 * „Guten Abend" / nachts „Hallo", Europe/Berlin) — für Admin,
 * Mitarbeiter und alle Rollen. Sie wird vorangestellt, nie doppelt:
 * Beginnt eine Vorlage selbst mit einer Anrede, bleibt sie allein.
 *
 * LÄNGEN-REGEL (Stefan, 12.12.2026, 14:14 Uhr): Die Headline im
 * Dashboard läuft IMMER auf höchstens ZWEI Zeilen — die Vorlagen
 * sind deshalb kurz gehalten (Anrede + Situations-Satz zusammen
 * ≈ max. 45 Zeichen); neue Vorlagen nur in dieser Länge ergänzen.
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

type Greeting = { text: string; kind: "problem" | "positiv" | "tageszeit"; template: number; keepCap?: boolean };

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const me = await findUser(user.email);
  if (!me) return NextResponse.json({ error: "Konto nicht gefunden." }, { status: 404 });

  const today = berlinDateStr(new Date());
  const hour = berlinHour();
  const weekday = new Date(`${today}T12:00:00`).getDay(); // 0 So … 6 Sa
  const company = await companyOfUser(me);
  const isOwner = Boolean(company && company.ownerEmail === me.email.toLowerCase());
  const ownedCompany = user.role === "lead" ? await companyOfOwner(me.email) : null;
  const isAdmin = Boolean(ownedCompany) && company?.id === ownedCompany?.id;

  const [myShifts, allTasksRaw] = await Promise.all([
    listJson<Shift>(shiftPrefix(me.email)),
    listJson<Task>("tmax/tasks/"),
  ]);
  const myActive = myShifts.find((s) => s.status === "running" || s.status === "paused") || null;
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

  let greeting: Greeting | null = null;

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
    const nowHHMM = new Date().toLocaleTimeString("de-DE", {
      timeZone: "Europe/Berlin",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    let present = 0;
    let expectedNow = 0;
    // PERFORMANCE (Stefan, 23:04 Uhr): Personen-Schleife parallel —
    // vorher 2 serielle Blob-Listen je Person (Begrüßung ~4,9 s).
    const perPerson = await Promise.all(
      people.map(async (p) => {
        const [entriesAll, shifts] = await Promise.all([
          listJson<ScheduleEntry>(schedulePrefix(p.email)),
          listJson<Shift>(shiftPrefix(p.email)),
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

    // ── Probleme zuerst ──────────────────────────────────────────────
    if (sick.length > 0 && unstaffed.length > 0) {
      greeting = {
        text: `${firstName(sick[0].userName)} ist krank — ${unstaffed[0].name} unbesetzt.`,
        kind: "problem",
        template: 1,
        keepCap: true, // Personenname am Anfang bleibt groß
      };
    } else if (sick.length > 0) {
      greeting = {
        text: `${firstName(sick[0].userName)} ist heute krank.`,
        kind: "problem",
        template: 2,
        keepCap: true, // Personenname am Anfang bleibt groß
      };
    } else if (unstaffed.length > 0) {
      greeting = {
        text: `Unbesetzt: ${unstaffed[0].name} ab ${unstaffed[0].startTime} Uhr.`,
        kind: "problem",
        template: 3,
      };
    } else if (companyOverdue.length > 1) {
      greeting = {
        text: `${companyOverdue.length} Aufgaben von gestern offen.`,
        kind: "problem",
        template: 4,
      };
    } else if (companyOverdue.length === 1) {
      const t = companyOverdue[0];
      greeting = {
        text: `„${t.siteName || t.title}" von gestern offen.`,
        kind: "problem",
        template: 5,
      };
    } else if (present > 0 && present === expectedNow && people.length > 1) {
      greeting = { text: "Alle da, alles im Plan.", kind: "positiv", template: 10 };
    } else if (present > 0 && people.length > 1) {
      greeting = {
        text: `${present} von ${expectedNow} sind im Einsatz.`,
        kind: "positiv",
        template: 11,
      };
    }
  }

  if (!greeting && myOverdue.length > 0) {
    const t = myOverdue[0];
    greeting = {
      text: `„${t.siteName || t.title}" von gestern offen.`,
      kind: "problem",
      template: 6,
    };
  }

  // ── Positives (eigener Zustand) ────────────────────────────────────
  if (!greeting && myActive?.status === "running") {
    greeting = {
      text: `Schicht läuft seit ${timeLabel(myActive.startAt)} Uhr.`,
      kind: "positiv",
      template: 7,
    };
  } else if (!greeting && myActive?.status === "paused") {
    greeting = { text: "Pause läuft — kurz durchatmen.", kind: "positiv", template: 8 };
  } else if (!greeting && myAllDone) {
    greeting = { text: "Alles erledigt heute. Starker Tag.", kind: "positiv", template: 9 };
  } else if (!greeting && myAreasTotal > 0 && myAreasDone > 0) {
    greeting = {
      text: `${myAreasDone} von ${myAreasTotal} Bereichen geschafft.`,
      kind: "positiv",
      template: 12,
    };
  }

  // ── Tageszeit ──────────────────────────────────────────────────────
  if (!greeting) {
    if (weekday === 1 && hour < 11) {
      greeting = { text: "Frisch in die Woche.", kind: "tageszeit", template: 14 };
    } else if (weekday === 5 && hour >= 14) {
      greeting = { text: "Das Wochenende ist in Sicht.", kind: "tageszeit", template: 19 };
    } else if (weekday === 0 || weekday === 6) {
      greeting = { text: "Schön, dass du da bist.", kind: "tageszeit", template: 20 };
    } else if (hour >= 22 || hour < 5) {
      greeting = { text: "Hallo — schön, dass du da bist.", kind: "tageszeit", template: 18 };
    } else if (hour < 11) {
      greeting = { text: "Guten Morgen.", kind: "tageszeit", template: 13 };
    } else if (hour < 14) {
      greeting = { text: "Guten Tag.", kind: "tageszeit", template: 15 };
    } else if (hour < 18) {
      greeting = { text: "Guten Tag.", kind: "tageszeit", template: 16 };
    } else {
      greeting = { text: "Guten Abend.", kind: "tageszeit", template: 17 };
    }
  }

  // Anrede voranstellen (nie doppelt, s. Kopf-Kommentar).
  const salutation =
    hour >= 5 && hour < 11
      ? "Guten Morgen"
      : hour >= 11 && hour < 18
        ? "Guten Tag"
        : hour >= 18 && hour < 23
          ? "Guten Abend"
          : "Hallo";
  // Aufbau (Stefan, 11.12.2026, 16:08 Uhr): „Guten Tag, 2 von 3 sind
  // schon im Einsatz." — Anrede, KOMMA, dann der Situations-Satz als
  // Fortsetzung (klein weiter, außer bei Nomen/Namen am Satzanfang).
  // Reine Tageszeit-Vorlagen („Guten Tag.") stehen allein.
  const PURE_SALUTATION = /^(Guten Morgen|Guten Tag|Guten Abend|Hallo)\.$/;
  // NOMEN-/NAMEN-REGEL (Stefan, 12.12.2026, 17:42 Uhr): „Schicht"
  // ist ein Nomen und bleibt groß („Guten Tag, Schicht läuft …") —
  // die alte Fassung schrieb es klein. Gleiches gilt für
  // Personennamen am Satzanfang (Vorlagen 1/2, per keepCap gesetzt).
  const KEEP_CAPITAL = new Set(["Pause", "Schicht", "Montagmorgen", "Freitag", "Samstag", "Sonntag", "Wochenend-Dienst"]);
  let text: string;
  if (PURE_SALUTATION.test(greeting.text)) {
    text = greeting.text;
  } else {
    let sit = greeting.text.replace(/^Hallo — /, "");
    const firstWord = sit.split(" ")[0];
    if (!greeting.keepCap && !KEEP_CAPITAL.has(firstWord) && !/^\d/.test(sit)) {
      sit = sit.charAt(0).toLowerCase() + sit.slice(1);
    }
    text = `${salutation}, ${sit}`;
  }

  return NextResponse.json({
    ...greeting,
    text,
    salutation,
    isOwner,
    company: company ? { name: company.name } : null,
  });
}
