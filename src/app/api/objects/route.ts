import { rateOn } from "@/lib/wage-terms";
import { entriesAt, shiftsAt } from "@/lib/workdata";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser, saveUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers, companyOfUser } from "@/lib/company";
import { listDocuments } from "@/lib/documents";
import { listInspections } from "@/lib/inspections";
import { notifyUser } from "@/lib/notify";
import { nextDeadline, type Deadline } from "@/lib/objectdeadline";
import {
  BILLING_LABELS,
  cleanContract,
  cleanCustomer,
  cleanHints,
  loadObjectFile,
  saveObjectFile,
  type ObjectFile,
} from "@/lib/objectfile";
import { listAbsences, listEntries } from "@/lib/planning";
import { companyTasks, listPlans, todayStr } from "@/lib/plans";
import { listReports } from "@/lib/reports";
import { listSites, shownImage, stockFor } from "@/lib/sites";
import { entryAt, worksAt } from "@/lib/site-crew";
import { listComplaints } from "@/lib/complaints";
import { listFormSubmissions } from "@/lib/forms";
import { listKeys } from "@/lib/keys";
import { currentUser } from "@/lib/session";
import { listJson } from "@/lib/store";
import {
  netMs,
  planDaysLabel,
  taskProgress,
  type Absence,
  type CleaningPlan,
  type Company,
  type JobSite,
  type Shift,
  type StoredUser,
  type Task,
  warDa,
} from "@/lib/types";

/**
 * Objekte + Objekt-Akte (13.12.2026).
 *  GET                → Admin: alle Objekte mit Kurzlage (zwei Sätze aus
 *                       echten Daten), Chips und Fristen.
 *  GET ?id=<siteId>   → Admin: die komplette Akte eines Objekts.
 *  GET ?hints=<Name>  → Kraft: Hinweise vor Ort, nur wenn zugeordnet.
 *  POST action=file.save   → Kunde, Vertrag, Hinweise speichern (Admin).
 *  POST action=rate.person → Stundenlohn einer Person (Admin).
 * Name/Adresse, Pläne, Aufgaben, Vertretung und Dokumente laufen über
 * die bestehenden Routen (company, admin/plans, tasks, admin/cover,
 * documents) — hier entsteht keine zweite Welt.
 */

type Ctx = { me: StoredUser; company: Company };

async function adminCtx(): Promise<Ctx | NextResponse> {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const company = await adminCompanyOf(me);
  if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
  return { me, company };
}

const norm = (s: string | undefined) => (s || "").trim().toLowerCase();
const first = (name: string) => name.trim().split(/\s+/)[0] || name;

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function daysAgo(iso: string, today: string): number {
  const a = new Date(`${iso.slice(0, 10)}T12:00:00`).getTime();
  const b = new Date(`${today}T12:00:00`).getTime();
  return Math.round((b - a) / 86400000);
}

function agoWord(n: number): string {
  if (n <= 0) return "heute";
  if (n === 1) return "gestern";
  return `vor ${n} Tagen`;
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] || "";
  return `${names.slice(0, -1).join(", ")} und ${names[names.length - 1]}`;
}

/** Bereiche eines Objekts = Vereinigung der Plan-Bereiche (Quelle der Kräfte-Listen). */
function siteAreas(plans: CleaningPlan[]): string[] {
  const out: string[] = [];
  for (const p of plans) for (const a of p.areas) if (!out.includes(a.label)) out.push(a.label);
  return out;
}

/**
 * Zwei Sätze, was an diesem Objekt Sache ist — nur aus echten Daten:
 * 1. Wer arbeitet hier wann (aktive Pläne) bzw. dass noch niemand fest
 *    eingeteilt ist. 2. Was gerade offen ist / zuletzt geschah.
 */
function summarize(opts: {
  plans: CleaningPlan[];
  openTasks: number;
  lastInspection?: string;
  absentNames: string[];
  deadline: Deadline | null;
  today: string;
}): string[] {
  const active = opts.plans.filter((p) => p.active);
  let s1: string;
  if (active.length === 0) {
    s1 = "Noch niemand ist hier fest eingeteilt.";
  } else {
    const byPerson = new Map<string, CleaningPlan[]>();
    for (const p of active) byPerson.set(p.assigneeName, [...(byPerson.get(p.assigneeName) || []), p]);
    const parts = [...byPerson.entries()].slice(0, 2).map(([name, ps]) => {
      const p = ps[0];
      return `${first(name)} ${planDaysLabel(p.weekdays)} ab ${p.startTime}`;
    });
    const more = byPerson.size > 2 ? ` und ${byPerson.size - 2} weitere` : "";
    s1 = `Hier arbeitet ${joinNames(parts)}${more}.`;
  }
  let s2: string;
  if (opts.absentNames.length) {
    s2 = `${joinNames(opts.absentNames.map(first))} ${opts.absentNames.length === 1 ? "fällt" : "fallen"} demnächst aus — Vertretung klären.`;
  } else if (opts.deadline?.remind) {
    s2 = `Die Kündigungsfrist läuft in ${opts.deadline.daysLeft} ${opts.deadline.daysLeft === 1 ? "Tag" : "Tagen"} ab.`;
  } else if (opts.openTasks > 0) {
    s2 = `${opts.openTasks} ${opts.openTasks === 1 ? "Aufgabe ist" : "Aufgaben sind"} offen.`;
  } else if (opts.lastInspection) {
    s2 = `Alles erledigt, letzte Kontrolle ${agoWord(daysAgo(opts.lastInspection, opts.today))}.`;
  } else {
    s2 = active.length ? "Gerade ist nichts offen." : "Lege einen Plan an, dann läuft es von selbst.";
  }
  return [s1, s2];
}

type Shared = {
  plans: CleaningPlan[];
  tasks: Task[];
  inspections: Awaited<ReturnType<typeof listInspections>>;
  absences: Absence[];
  people: StoredUser[];
  images: Map<string, string | undefined>;
};

async function loadShared(company: Company, me: StoredUser): Promise<Shared> {
  const [plans, tasks, inspections, absences, members, siteRecords] = await Promise.all([
    listPlans(company.id),
    companyTasks(company.id),
    listInspections(company.id).catch(() => []),
    listAbsences(company.id).catch(() => []),
    companyMembers(company.id),
    listSites(company.id).catch(() => []),
  ]);
  const owner = norm(company.ownerEmail) === norm(me.email) ? me : (await findUser(company.ownerEmail)) || me;
  const people = [owner, ...members.filter((m) => norm(m.email) !== norm(owner.email))];
  // Dasselbe Bild wie überall: eigenes Foto, Straßenbild, sonst passend zur Branche.
  const images = new Map<string, string | undefined>((company.sites || []).map((x) => [norm(x.name), x.address || x.street ? stockFor(x.name) : undefined]));
  for (const r of siteRecords) images.set(norm(r.name), shownImage(r, Boolean(images.get(norm(r.name)))));
  return { plans, tasks, inspections, absences, people, images };
}

function siteSlice(site: JobSite, shared: Shared, today: string) {
  const plans = shared.plans.filter((p) => p.siteId === site.id || norm(p.siteName) === norm(site.name));
  const tasks = shared.tasks.filter((t) => norm(t.siteName) === norm(site.name));
  const openTasks = tasks.filter((t) => !taskProgress(t).complete && t.date <= today);
  const inspections = shared.inspections
    .filter((i) => norm(i.site) === norm(site.name))
    .sort((a, b) => b.at.localeCompare(a.at));
  const assignees = [...new Set(plans.filter((p) => p.active).map((p) => norm(p.assigneeEmail)))];
  const horizon = addDays(today, 14);
  const absences = shared.absences.filter(
    (a) => a.status !== "abgelehnt" && assignees.includes(norm(a.userEmail)) && a.to >= today && a.from <= horizon,
  );
  return { plans, tasks, openTasks, inspections, assignees, absences };
}

function cityOf(site: JobSite): string | undefined {
  if (site.city) return site.city;
  const m = /\d{5}\s+(.+)$/.exec(site.address || "");
  return m ? m[1].trim() : undefined;
}

/** Fristen, die gerade gemeldet werden oder schon gemeldet sind (je Server). */
const reminding = new Set<string>();

export async function GET(req: Request) {
  const url = new URL(req.url);
  const hintsFor = url.searchParams.get("hints");
  if (hintsFor !== null) return workerHints(hintsFor);
  const mineFor = url.searchParams.get("mine");
  if (mineFor !== null) return workerObject(mineFor);

  const ctx = await adminCtx();
  if (ctx instanceof NextResponse) return ctx;
  const { me, company } = ctx;
  const today = todayStr();
  const shared = await loadShared(company, me);
  const sites = company.sites || [];
  const id = url.searchParams.get("id");

  if (!id) {
    // Woche und Live je Objekt (13.12.2026, Desktop-Übersicht im Dashboard):
    // Schichten aller Personen der Firma, zugeordnet über das Objekt-Label.
    const weekStart = (() => {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      return d.getTime();
    })();
    const allShifts = (
      await Promise.all(
        shared.people.map((p) =>
          shiftsAt(company.id, p.email)
            .catch(() => [] as Shift[])
            .then((l) => l.map((sh) => ({ sh, who: first(p.name || p.email), email: norm(p.email) }))),
        ),
      )
    ).flat();
    const list = await Promise.all(
      sites.map(async (site) => {
        const mine = allShifts.filter(({ sh }) => norm(sh.label) === norm(site.name));
        const weekMs = mine
          .filter(({ sh }) => new Date(sh.startAt).getTime() >= weekStart)
          .reduce((t, { sh }) => t + netMs(sh), 0);
        const live = [...new Set(mine.filter(({ sh }) => sh.status === "running" || sh.status === "paused").map(({ who }) => who))];
        // Wer gerade vor Ort ist — mit Bild und Startzeit (14.12.2026).
        const liveNow = mine
          .filter(({ sh }) => sh.status === "running" || sh.status === "paused")
          .map(({ sh, email }) => {
            const u = shared.people.find((p) => norm(p.email) === email);
            return { name: u?.name || email, email: u?.email || email, avatarUrl: u?.avatarUrl, startAt: sh.startAt, paused: sh.status === "paused" };
          });
        // Wer am Objekt mitarbeitet (Stefan, 13.12.2026, 19:30 Uhr): fest
        // eingeteilt (Putzplan) oder in den letzten 30 Tagen dort gewesen.
        const since = Date.now() - 30 * 864e5;
        const crewMails = new Set([
          ...mine.filter(({ sh }) => new Date(sh.startAt).getTime() >= since).map(({ email }) => email),
        ]);
        const file = await loadObjectFile(company, site).catch(() => null);
        const slice = siteSlice(site, shared, today);
        const deadline = nextDeadline(file?.contract, today);
        const absentNames = [...new Set(slice.absences.map((a) => a.userName))];
        const client = shared.people.find((p) => norm(p.email) === norm(site.clientEmail));
        const areas = siteAreas(slice.plans);
        const lastActivity = [slice.inspections[0]?.at, ...slice.tasks.map((t) => t.completedAt || t.createdAt)]
          .filter(Boolean)
          .sort()
          .pop();
        return {
          id: site.id,
          name: site.name,
          city: cityOf(site),
          address: site.address,
          lat: site.lat,
          lng: site.lng,
          imageUrl: shared.images.get(norm(site.name)),
          customer: file?.customer?.company || client?.name || site.clientEmail || null,
          summary: summarize({
            plans: slice.plans,
            openTasks: slice.openTasks.length,
            lastInspection: slice.inspections[0]?.at,
            absentNames,
            deadline,
            today,
          }),
          areas: areas.length,
          openTasks: slice.openTasks.length,
          // Dieselben Leute wie auf den Gesichtern: fest eingeteilt oder in den letzten 30 Tagen hier.
          team: new Set([...slice.assignees, ...crewMails]).size,
          crew: shared.people
            .filter((p) => crewMails.has(norm(p.email)) || slice.assignees.includes(norm(p.email)))
            .slice(0, 8)
            .map((p) => ({ name: p.name || p.email, email: p.email, avatarUrl: p.avatarUrl })),
          absent: absentNames.length,
          deadline,
          hasContract: Boolean(file?.contract),
          lastActivity: lastActivity || null,
          weekMs,
          live,
          liveNow,
          todayTasks: slice.tasks.filter((t) => t.date === today).length,
          todayDone: slice.tasks.filter((t) => t.date === today && taskProgress(t).complete).length,
        };
      }),
    );
    // Fristen-Wächter: einmal je Frist eine Inbox-Erinnerung an den Admin.
    await Promise.all(
      list
        .filter((o) => o.deadline?.remind)
        .map(async (o) => {
          const site = sites.find((s) => s.id === o.id)!;
          // Zwei Aufrufe gleichzeitig (Start der App): nur einer meldet.
          const once = `${company.id}:${o.id}:${o.deadline!.deadline}`;
          if (reminding.has(once)) return;
          reminding.add(once);
          const file = await loadObjectFile(company, site);
          if (!file || file.notifiedDeadline === o.deadline!.deadline) return;
          await saveObjectFile({ ...file, notifiedDeadline: o.deadline!.deadline });
          await notifyUser({
            userEmail: me.email,
            companyId: company.id,
            kind: "contract.deadline",
            title: `Frist am Objekt „${o.name}"`,
            body:
              o.deadline!.kind === "auto"
                ? `Kündigen geht noch bis ${fmtDate(o.deadline!.deadline)}, sonst verlängert sich der Vertrag über den ${fmtDate(o.deadline!.endDate)} hinaus.`
                : `Der Vertrag endet am ${fmtDate(o.deadline!.endDate)}. Bis ${fmtDate(o.deadline!.deadline)} klären, wie es weitergeht.`,
          }).catch(() => undefined);
        }),
    );
    return NextResponse.json({ objects: list });
  }

  // Aus einer Aufgabe oder Schicht heraus kennt die App nur den Namen.
  const site = sites.find((s) => s.id === id) || sites.find((s) => norm(s.name) === norm(id));
  if (!site) return NextResponse.json({ error: "Objekt nicht gefunden." }, { status: 404 });
  const file = await loadObjectFile(company, site);
  const slice = siteSlice(site, shared, today);
  const deadline = nextDeadline(file?.contract, today);
  const horizon = addDays(today, 14);

  // Kommende Einsätze am Objekt: aus den Putzplänen und einzeln geplant (31.12.2026: vorher fehlten die einzelnen,
  // nach „Einsatz planen" stand auf der Objekt-Seite nichts).
  const planIds = new Set(slice.plans.map((p) => p.id));
  const workers = shared.people.filter((p) => (p.memberRole || "worker") !== "client");
  const entries = (
    await Promise.all(workers.map((p) => entriesAt(company.id, p.email).catch(() => []).then((list) => list.map((x) => ({ ...x, userEmail: norm(p.email) })))))
  )
    .flat()
    .filter((e) => (e.planId && planIds.has(e.planId)) || entryAt(e, site))
    .filter((e) => e.date >= today && e.date <= horizon)
    .sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`))
    .slice(0, 20);

  // Zahlen am Objekt: echte Schichten der letzten 30 Tage mit passendem Ort.
  const since = addDays(today, -30);
  const { matchSite } = await import("@/lib/geo");
  const shiftLists = await Promise.all(
    shared.people
      .filter((p) => (p.memberRole || "worker") !== "client")
      .map((p) => shiftsAt(company.id, p.email).catch(() => [] as Shift[])),
  );
  const siteShifts = shiftLists
    .flat()
    .filter((s) => s.startAt.slice(0, 10) >= since && matchSite([site], s.label)?.id === site.id);
  const hoursMs = siteShifts.reduce((sum, s) => sum + netMs(s), 0);

  // Wirtschaftlichkeit (15.12.2026): Stunden je Person, Lohnkosten, Umsatz, Marge — letzte 30 Tage.
  const perPerson = new Map<string, { minutes: number; shifts: number }>();
  for (const s of siteShifts) {
    const key = norm(s.userEmail || "");
    if (!key) continue;
    const cur = perPerson.get(key) || { minutes: 0, shifts: 0 };
    cur.minutes += Math.round(netMs(s) / 60000);
    cur.shifts += 1;
    perPerson.set(key, cur);
  }
  const rateOf = (email: string, day?: string) => rateOn(shared.people.find((p) => norm(p.email) === email)?.payroll, day) ?? null;
  let labor = 0;
  let laborKnown = true;
  for (const [email, v] of perPerson) {
    const r = rateOf(email);
    if (r == null) laborKnown = false;
    else labor += (v.minutes / 60) * r;
  }
  // Ein Einsatz = das Objekt einmal gereinigt, egal mit wie vielen Leuten (Stefan, 30.12.2026, 04:02: „logischer machen").
  // Schichten, die sich zeitlich überschneiden, zählen zusammen als ein Einsatz. Vorher zählte jede Schicht, zwei Leute
  // bei einem Termin wurden doppelt abgerechnet.
  const spans = siteShifts
    .map((x) => ({ from: Date.parse(x.startAt), to: x.endAt ? Date.parse(x.endAt) : Date.parse(x.startAt) }))
    .filter((x) => Number.isFinite(x.from))
    .sort((a, b) => a.from - b.from);
  let visits = 0;
  let until = -Infinity;
  for (const x of spans) {
    if (x.from >= until) visits += 1;
    until = Math.max(until, x.to, x.from);
  }
  const contract = file?.contract;
  const amount = typeof contract?.amount === "number" ? contract.amount : null;
  const revenue =
    amount == null
      ? null
      : contract?.billing === "pauschale"
        ? amount
        : contract?.billing === "einsatz"
          ? amount * visits
          : amount * (hoursMs / 3600000);
  const economics = {
    revenue: revenue == null ? null : Math.round(revenue * 100) / 100,
    labor: Math.round(labor * 100) / 100,
    laborComplete: laborKnown,
    margin: revenue == null ? null : Math.round((revenue - labor) * 100) / 100,
    marginPct: revenue ? Math.round(((revenue - labor) / revenue) * 1000) / 10 : null,
    billing: contract?.billing ?? null,
    amount,
    visits,
  };

  // Wer hierher gehört: fest eingeteilt, mit einem Einsatz in den nächsten zwei Wochen oder in den letzten 30 Tagen da.
  const hereMails = new Set([...slice.assignees, ...entries.map((e) => e.userEmail), ...perPerson.keys()]);

  const [documents, reports, complaints, forms, keys] = await Promise.all([
    listDocuments(company.id).then((d) => d.filter((x) => x.siteId === site.id || norm(x.siteName) === norm(site.name))),
    listReports(company.id).then((r) => r.filter((x) => x.siteId === site.id)).catch(() => []),
    listComplaints(company.id).then((l) => l.filter((x) => norm(x.siteName) === norm(site.name))).catch(() => []),
    listFormSubmissions(company.id).then((l) => l.filter((x) => norm(x.site) === norm(site.name))).catch(() => []),
    listKeys(company.id).then((l) => l.filter((x) => norm(x.siteName) === norm(site.name))).catch(() => []),
  ]);

  const client = shared.people.find((p) => norm(p.email) === norm(site.clientEmail));
  const clientState = !site.clientEmail
    ? "none"
    : client && (client.memberRole || "worker") === "client"
      ? warDa(client)
        ? "active"
        : "invited"
      : "invited";

  const peopleOut = shared.people
    .filter((p) => (p.memberRole || "worker") !== "client")
    .map((p) => ({
      email: norm(p.email),
      name: p.name,
      avatarUrl: p.avatarUrl,
      hourlyRate: rateOn(p.payroll) ?? null,
      assigned: hereMails.has(norm(p.email)),
      ...(norm(p.email) === norm(company.ownerEmail) ? { owner: true } : {}),
    }));

  const absentNames = [...new Set(slice.absences.map((a) => a.userName))];
  return NextResponse.json({
    object: {
      site,
      imageUrl: shared.images.get(norm(site.name)),
      city: cityOf(site),
      file,
      billingLabels: BILLING_LABELS,
      deadline,
      summary: summarize({
        plans: slice.plans,
        openTasks: slice.openTasks.length,
        lastInspection: slice.inspections[0]?.at,
        absentNames,
        deadline,
        today,
      }),
      areas: siteAreas(slice.plans),
      plans: slice.plans,
      entries,
      absences: slice.absences,
      people: peopleOut,
      tasks: slice.tasks
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, 30)
        .map((t) => ({ ...t, progress: taskProgress(t) })),
      inspections: slice.inspections.slice(0, 20).map((i) => ({ ...i, photo: i.photo ? true : undefined })),
      reports: reports.slice(0, 10),
      // Alles, was sonst an diesem Objekt abgelegt ist (Stefan, 30.12.2026, 04:01: „alles, was zum Objekt gehört, am Objekt"):
      // nur Anzahl und letzter Tag, die Einträge selbst stehen in ihrem Bereich.
      filed: {
        inspections: { count: slice.inspections.length, at: slice.inspections[0]?.at || null },
        complaints: { count: complaints.length, open: complaints.filter((c) => c.status !== "erledigt").length, at: complaints.map((c) => c.createdAt).sort().pop() || null },
        forms: { count: forms.length, at: forms[0]?.createdAt || null },
        keys: { count: keys.length },
      },
      documents: documents.map((d) => ({
        id: d.id,
        title: d.title,
        fileName: d.fileName,
        fileUrl: d.fileUrl.startsWith("data:") ? null : d.fileUrl,
        contentType: d.contentType,
        createdAt: d.createdAt,
      })),
      client: site.clientEmail
        ? { email: site.clientEmail, name: client?.name || null, state: clientState }
        : { email: null, name: null, state: "none" },
      numbers: {
        shifts: siteShifts.length,
        hours: Math.round((hoursMs / 3600000) * 10) / 10,
        since,
        byPerson: [...perPerson.entries()].map(([email, v]) => ({ email, ...v })),
      },
      economics,
    },
  });
}

function fmtDate(d: string): string {
  const [y, m, day] = d.split("-");
  return `${day}.${m}.${y}`;
}

/** „Mein Objekt" für Kräfte (15.12.2026): eigene Zeiten und Verdienst am Objekt,
 *  Arbeitgeber, Adresse, die eigenen nächsten Einsätze. Nichts von anderen. */
async function workerObject(siteName: string) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ mine: null });
  const site = (company.sites || []).find((s) => norm(s.name) === norm(siteName));
  if (!site) return NextResponse.json({ mine: null });
  const email = norm(me.email);
  const { matchSite } = await import("@/lib/geo");
  const shifts = (await listJson<Shift>(`tmax/shifts/${encodeURIComponent(email)}/`).catch(() => [] as Shift[]))
    .filter((s) => matchSite([site], s.label)?.id === site.id);
  const today = todayStr();
  const monthStart = today.slice(0, 8) + "01";
  const ms = shifts.reduce((t, s) => t + netMs(s), 0);
  const msMonth = shifts.filter((s) => s.startAt.slice(0, 10) >= monthStart).reduce((t, s) => t + netMs(s), 0);
  const rate = rateOn(me.payroll) ?? null;
  const entries = (await listEntries(email).catch(() => []))
    .filter((e) => e.date >= today && norm(e.label || e.title || "") === norm(site.name))
    .sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`))
    .slice(0, 6);
  const owner = await findUser(company.ownerEmail).catch(() => null);
  const last = shifts.map((s) => s.startAt).sort().pop() || null;
  return NextResponse.json({
    mine: {
      site: site.name,
      address: [site.street, [site.zip, site.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || site.address || null,
      employer: { company: company.name, name: owner?.name || null, email: company.ownerEmail, phone: owner?.phone || null, avatarUrl: owner?.avatarUrl || null },
      shifts: shifts.length,
      hours: Math.round((ms / 3600000) * 10) / 10,
      hoursMonth: Math.round((msMonth / 3600000) * 10) / 10,
      hourlyRate: rate,
      earned: rate != null ? Math.round((ms / 3600000) * rate * 100) / 100 : null,
      earnedMonth: rate != null ? Math.round((msMonth / 3600000) * rate * 100) / 100 : null,
      lastAt: last,
      next: entries.map((e) => ({ date: e.date, startTime: e.startTime, endTime: e.endTime })),
    },
  });
}

/** Hinweise vor Ort für Kräfte — nur wenn sie dem Objekt zugeordnet sind. */
async function workerHints(siteName: string) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  if ((me.memberRole || "worker") === "client") return NextResponse.json({ hints: null });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ hints: null });
  const site = (company.sites || []).find((s) => norm(s.name) === norm(siteName));
  if (!site) return NextResponse.json({ hints: null });
  const assigned = await worksAt(me, company, site);
  if (!assigned) return NextResponse.json({ hints: null });
  const file = await loadObjectFile(company, site);
  const h = file?.hints;
  return NextResponse.json({
    hints: h
      ? {
          access: h.access || null,
          alarmHint: h.alarmHint || null,
          materials: h.materials || null,
          todo: h.todo || null,
          wifiName: h.wifiName || null,
          wifiPassword: h.wifiPassword || null,
          parking: h.parking || null,
          onSite: h.onSite || null,
        }
      : null,
  });
}

export async function POST(req: Request) {
  const ctx = await adminCtx();
  if (ctx instanceof NextResponse) return ctx;
  const { me, company } = ctx;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action || "");

  if (action === "file.save") {
    const site = (company.sites || []).find((s) => s.id === String(body.siteId || ""));
    if (!site) return NextResponse.json({ error: "Objekt nicht gefunden." }, { status: 404 });
    const prev = (await loadObjectFile(company, site)) || null;
    const next: ObjectFile = {
      siteId: site.id,
      companyId: company.id,
      customer: "customer" in body ? cleanCustomer(body.customer) : prev?.customer,
      contract: "contract" in body ? cleanContract(body.contract) : prev?.contract,
      hints: "hints" in body ? cleanHints(body.hints) : prev?.hints,
      // Wer die Beispiel-Daten bearbeitet, macht sie zu eigenen.
      demo: undefined,
      notifiedDeadline: prev?.notifiedDeadline,
      updatedAt: new Date().toISOString(),
      updatedBy: me.email,
    };
    if (next.contract?.term === "befristet" && !next.contract.endDate) {
      return NextResponse.json({ error: "Bei befristeten Verträgen fehlt das Laufzeitende." }, { status: 400 });
    }
    await saveObjectFile(next);
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: me.email,
      action: "object.file",
      summary: `Objekt-Akte „${site.name}" gepflegt.`,
    });
    return NextResponse.json({ file: next, deadline: nextDeadline(next.contract, todayStr()) });
  }

  if (action === "rate.person") {
    const email = norm(String(body.email || ""));
    const raw = body.hourlyRate;
    const rate = raw === null || raw === "" ? undefined : Number(String(raw).replace(",", "."));
    if (rate !== undefined && (!Number.isFinite(rate) || rate < 0 || rate > 10000)) {
      return NextResponse.json({ error: "Bitte gib einen gültigen Stundenlohn ein." }, { status: 400 });
    }
    // Der Lohn anderer steht im Vertrag (Stefan, 16.12.2026): ändern nur mit
    // einer Vertragsänderung, der die Person zustimmt (lib/amendments.ts).
    // Frei eintragen kann nur die Inhaberin ihren eigenen Rechenwert.
    if (email !== norm(company.ownerEmail) || norm(me.email) !== email) {
      return NextResponse.json({ error: "Der Lohn steht im Vertrag. Er ändert sich nur mit einer Vertragsänderung, der die Person zustimmt.", reason: "contract" }, { status: 409 });
    }
    const members = await companyMembers(company.id);
    const person = norm(me.email) === email ? me : members.find((m) => norm(m.email) === email);
    if (!person || (person.memberRole || "worker") === "client") {
      return NextResponse.json({ error: "Diese Person gehört nicht zu deinem Team." }, { status: 404 });
    }
    await saveUser({
      ...person,
      payroll: { ...(person.payroll || {}), rates: undefined, hourlyRate: rate === undefined ? undefined : Math.round(rate * 100) / 100 },
    });
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: email,
      action: "payroll.rate",
      summary: `Stundenlohn von ${person.name}: ${rate === undefined ? "entfernt" : `${rate.toLocaleString("de-DE")} €`}`,
    });
    return NextResponse.json({ email, hourlyRate: rate ?? null });
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
