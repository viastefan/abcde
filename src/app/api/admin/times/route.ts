import { OWN_CASE_TEXT, ownCase } from "@/lib/wage-terms";
import { reportSource } from "@/lib/shift-check-load";
import { reportLines, type ReportLine, type ShiftReport } from "@/lib/shift-check-report";
import type { Lang } from "@/lib/i18n/core";
import { entriesAt, shiftsAt } from "@/lib/workdata";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { approvalSnapshot, shiftTimeDigest, verifyApproval } from "@/lib/approval";
import { notifyUser } from "@/lib/notify";
import { berlinDateStr } from "@/lib/planist";
import { logShiftEvent } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { listJson, putJson } from "@/lib/store";
import { breakMsTotal, netMs, type Company, type Shift } from "@/lib/types";

const shiftPath = (email: string, id: string) =>
  `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/${id}.json`;
const shiftPrefix = (email: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`;

async function ownCompany(): Promise<
  | { user: NonNullable<Awaited<ReturnType<typeof currentUser>>>; company: Company }
  | { error: NextResponse }
> {
  const user = await currentUser();
  if (!user) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  if (user.role !== "lead") {
    return { error: NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 }) };
  }
  const me = await findUser(user.email);
  const company = me ? await companyOfUser(me) : null;
  if (!company) {
    return { error: NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 }) };
  }
  return { user, company };
}

export type TimeRow = {
  id: string;
  userEmail: string;
  userName: string;
  startAt: string;
  endAt?: string;
  label?: string;
  netMinutes: number;
  /** Start-Standorte der Schicht (Bündel 11) — der Admin sieht je
      Schicht, wo ein- und beendet wurde. */
  startGeo?: Shift["startGeo"];
  endGeo?: Shift["endGeo"];
  /** Pausenzeit als EIGENE Größe neben der Arbeitszeit (Bündel 3). */
  breakMinutes: number;
  /** Die einzelnen Pausen als feste Einträge (von–bis + Start-Standorte). */
  breaks: { startAt: string; endAt?: string; startGeo?: Shift["startGeo"]; endGeo?: Shift["endGeo"] }[];
  offline?: boolean;
  /** Nachtrag-Markierung (Bündel 10): Schicht aus freigegebenem Zeit-Nachtrag. */
  lateEntry?: boolean;
  approval?: Shift["approval"];
  /** Schicht-Bestätigung (lib/shift-check-report.ts), nur bei offenen Zeiten, Sätze in vier Sprachen. */
  check?: ShiftReport;
  /** Nur mit ?id=: jede geprüfte Einzelheit als Zeile, für das Blatt der Schicht. */
  lines?: Record<Lang, ReportLine[]>;
  /** Stand vor der Korrektur einer zurückgeschickten Zeit (lib/time-fix.ts). */
  before?: { startAt: string; endAt: string; netMinutes: number };
  /** Erklärung der Person dazu. */
  note?: string;
  /** Eigene Zeit einer eingeladenen Leitung: entscheidet jemand anderes. */
  own?: boolean;
  /** Prüfung der Freigabe gegen ihren Schnappschuss (lib/approval). */
  approvalCheck?: ReturnType<typeof verifyApproval>;
  /** Korrektur-Vorgang: ersetzt die freigegebene Schicht mit dieser ID. */
  correctsShiftId?: string;
  correctionReason?: string;
  /** Plausibilität: ungewöhnlich lange Schicht (über 14 Std. netto). */
  tooLong?: boolean;
  /** Arbeitsschein-Status (Bündel 8): Mitarbeiter- und Kunden-Unterschrift. */
  signedEmployee?: string;
  signedCustomer?: string;
};

/** Alle abgeschlossenen Schichten der Firma (inkl. Admin selbst) mit Freigabe-Stand. */
async function companyShifts(company: Company): Promise<{ email: string; name: string; shifts: Shift[] }[]> {
  const owner = await findUser(company.ownerEmail);
  const members = await companyMembers(company.id);
  const people = [
    ...(owner ? [{ email: owner.email, name: owner.name }] : []),
    ...members
      .filter((m) => m.email.toLowerCase() !== company.ownerEmail.toLowerCase())
      .map((m) => ({ email: m.email, name: m.name })),
  ];
  const out: { email: string; name: string; shifts: Shift[] }[] = [];
  for (const person of people) {
    const shifts = (await shiftsAt(company.id, person.email)).filter(
      // Archiv-Zeiten aus einer Daten-Übernahme stehen nicht zur Freigabe.
      (s) => s.status === "done" && !s.importBatchId,
    );
    out.push({ email: person.email, name: person.name, shifts });
  }
  return out;
}

/**
 * Zeit-Freigaben (Masterprompt 9.4): Liste aller abgeschlossenen
 * Schichten der Firma mit ihrem Freigabe-Stand. Filter: ?email=,
 * ?from=YYYY-MM-DD, ?to=YYYY-MM-DD (jeweils optional). ?id= liefert genau
 * eine Schicht, dann immer mit Prüfung, auch wenn sie schon entschieden ist.
 */
export async function GET(req: Request) {
  const gate = await ownCompany();
  if ("error" in gate) return gate.error;
  const params = new URL(req.url).searchParams;
  const emailFilter = (params.get("email") || "").toLowerCase();
  const only = params.get("id") || "";
  const from = /^\d{4}-\d{2}-\d{2}$/.test(params.get("from") || "") ? params.get("from")! : null;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(params.get("to") || "") ? params.get("to")! : null;

  const groups = await companyShifts(gate.company);
  const rows: TimeRow[] = [];
  const report = await reportSource(gate.company);
  for (const group of groups) {
    if (emailFilter && group.email.toLowerCase() !== emailFilter) continue;
    if (only && !group.shifts.some((s) => s.id === only)) continue;
    const plan = only || group.shifts.some((s) => !s.approval) ? await entriesAt(gate.company.id, group.email) : [];
    for (const s of group.shifts) {
      if (only && s.id !== only) continue;
      const day = berlinDateStr(s.startAt);
      if (from && day < from) continue;
      if (to && day > to) continue;
      const check = only || !s.approval ? report(s, { plan, others: group.shifts }) : undefined;
      const fix = s.timeFixes?.[s.timeFixes.length - 1];
      const said = fix && (!s.checkNote || fix.at > s.checkNote.at) ? fix.reason : s.checkNote?.text;
      rows.push({
        id: s.id,
        userEmail: group.email,
        userName: group.name,
        startAt: s.startAt,
        endAt: s.endAt,
        label: s.label,
        netMinutes: Math.round(netMs(s) / 60000),
        startGeo: s.startGeo,
        endGeo: s.endGeo,
        breakMinutes: Math.round(breakMsTotal(s) / 60000),
        breaks: (s.breaks || []).map((b) => ({ startAt: b.startAt, endAt: b.endAt, startGeo: b.startGeo, endGeo: b.endGeo })),
        offline: s.offline || undefined,
        lateEntry: s.lateEntry || undefined,
        approval: s.approval,
        ...(check ? { check } : {}),
        ...(check && only ? { lines: reportLines(check) } : {}),
        ...((only || !s.approval) && ownCase(gate.company, gate.user.email, group.email) ? { own: true } : {}),
        // Was die Person zuletzt geschrieben hat: zur Korrektur oder zu einem Hinweis.
        ...(said ? { note: said } : {}),
        ...(fix?.changed && !s.approval ? { before: { startAt: fix.startAt, endAt: fix.endAt, netMinutes: Math.max(0, Math.round((Date.parse(fix.endAt) - Date.parse(fix.startAt)) / 60000) - fix.breakMinutes) } } : {}),
        approvalCheck: verifyApproval(s),
        correctsShiftId: s.correctsShiftId,
        correctionReason: s.correctionReason,
        tooLong: netMs(s) > 14 * 3600_000 || undefined,
        signedEmployee: s.employeeSignature?.signedAt,
        signedCustomer: s.signature?.signedAt,
      });
    }
  }
  rows.sort((a, b) => b.startAt.localeCompare(a.startAt));
  return NextResponse.json({ times: rows });
}

/**
 * Zeiten freigeben oder zurückschicken. Body:
 * { decision: "freigegeben" | "zurueck", ids: string[], comment?: string }
 * Jede Schicht wird einzeln im Datensatz ihres Besitzers entschieden;
 * der Mitarbeiter wird einmal pro Person benachrichtigt.
 */
export async function PATCH(req: Request) {
  const gate = await ownCompany();
  if ("error" in gate) return gate.error;
  const { user, company } = gate;
  const body = await req.json().catch(() => ({}));
  const decision = body.decision === "zurueck" ? "zurueck" : body.decision === "freigegeben" ? "freigegeben" : null;
  const ids: string[] = Array.isArray(body.ids)
    ? body.ids.filter((x: unknown): x is string => typeof x === "string" && x.length > 0).slice(0, 200)
    : [];
  const comment =
    typeof body.comment === "string" && body.comment.trim() ? body.comment.trim().slice(0, 300) : undefined;
  if (!decision) return NextResponse.json({ error: "Entscheidung fehlt." }, { status: 400 });
  if (!ids.length) return NextResponse.json({ error: "Keine Schichten angegeben." }, { status: 400 });
  if (decision === "zurueck" && !comment) {
    return NextResponse.json(
      { error: "Beim Zurückschicken bitte einen kurzen Kommentar angeben." },
      { status: 400 },
    );
  }

  const groups = await companyShifts(company);
  const wanted = new Set(ids);
  const now = new Date().toISOString();
  let decided = 0;
  let locked = 0;
  let own = 0;
  const perPerson = new Map<string, { name: string; count: number; last?: string }>();
  for (const group of groups) {
    for (const shift of group.shifts) {
      if (!wanted.has(shift.id)) continue;
      if (decision === "freigegeben" && ownCase(company, user.email, group.email)) {
        own += 1;
        continue;
      }
      // Gesperrt (Sicherheits-Runde): Eine freigegebene Schicht wird nie
      // neu entschieden — weder zurückgeschickt noch erneut freigegeben.
      // Änderungen laufen ausschließlich über den Korrektur-Vorgang.
      if (shift.approval?.status === "freigegeben") {
        locked += 1;
        continue;
      }
      shift.approval = {
        status: decision,
        by: user.email,
        byName: user.name,
        at: now,
        comment,
        ...(decision === "freigegeben"
          ? { digest: shiftTimeDigest(shift), snapshot: approvalSnapshot(shift) }
          : {}),
      };
      await putJson(shiftPath(group.email, shift.id), shift);
      decided += 1;
      await logShiftEvent(
        { email: user.email, name: user.name },
        shift,
        "time.decide",
        `Zeit ${decision === "freigegeben" ? "freigegeben" : "zurückgeschickt"} · ${group.name} · Schicht ${shift.startAt}${
          shift.approval.snapshot ? ` · ${shift.approval.snapshot.netMinutes} Min. netto · Prüfsumme ${shift.approval.digest?.slice(0, 16)}` : ""
        }${comment ? ` · Hinweis: ${comment}` : ""}`,
      );
      const agg: { name: string; count: number; last?: string } = perPerson.get(group.email) || { name: group.name, count: 0 };
      agg.count += 1;
      agg.last = shift.id;
      perPerson.set(group.email, agg);
    }
  }
  if (!decided && own) return NextResponse.json({ error: OWN_CASE_TEXT, own }, { status: 403 });
  if (!decided && locked) {
    return NextResponse.json(
      { error: "Schon freigegeben und gesperrt. Änderungen bitte als Korrektur anlegen.", locked },
      { status: 409 },
    );
  }
  if (!decided) {
    return NextResponse.json({ error: "Keine passenden Schichten in deiner Firma gefunden." }, { status: 404 });
  }
  for (const [email, agg] of perPerson) {
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: email,
      action: "time.decide",
      summary: `${agg.count} ${agg.count === 1 ? "Schicht" : "Schichten"} von ${agg.name} ${
        decision === "freigegeben" ? "freigegeben" : "zurückgeschickt"
      }${comment ? ` — „${comment}"` : ""}.`,
    });
    if (email.toLowerCase() !== user.email.toLowerCase()) {
      await notifyUser({
        userEmail: email,
        companyId: company.id,
        kind: "time.decision",
        title: decision === "freigegeben" ? "Zeiten freigegeben" : "Zeiten zurückgeschickt",
        body:
          decision === "freigegeben"
            ? `${user.name} hat ${agg.count} ${agg.count === 1 ? "Schicht" : "Schichten"} von dir freigegeben.`
            : `${user.name} hat ${agg.count} ${agg.count === 1 ? "Schicht" : "Schichten"} zurückgeschickt: „${comment}" Bitte ansehen und korrigieren.`,
        // Ein Tipp öffnet die Schicht mit ihrem Stand und dem Protokoll.
        ...(agg.last ? { ref: { type: "time" as const, id: agg.last, email: email.toLowerCase() } } : {}),
      });
    }
  }
  return NextResponse.json({ ok: true, decided, locked, ...(own ? { own } : {}) });
}

/**
 * Korrektur-Vorgang (Sicherheits-Runde, 13.12.2026): Eine FREIGEGEBENE
 * Schicht wird nie geändert. Der Admin legt stattdessen einen neuen
 * Eintrag an, der auf das Original verweist — mit Pflicht-Begründung,
 * Wer + Wann (Server-Zeit). Body:
 * { shiftId, startAt (ISO), endAt (ISO), breakMinutes, reason }
 * Der neue Eintrag ist sofort freigegeben (der Admin entscheidet) und
 * trägt Schnappschuss + Prüfsumme; Lohn und Export zählen ab dann ihn
 * statt des Originals (lib/approval.effectiveApproved).
 */
export async function POST(req: Request) {
  const gate = await ownCompany();
  if ("error" in gate) return gate.error;
  const { user, company } = gate;
  const body = await req.json().catch(() => ({}));
  const shiftId = typeof body.shiftId === "string" ? body.shiftId : "";
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 300) : "";
  const start = typeof body.startAt === "string" ? new Date(body.startAt) : null;
  const end = typeof body.endAt === "string" ? new Date(body.endAt) : null;
  const breakRaw = Number(body.breakMinutes);
  if (!shiftId) return NextResponse.json({ error: "Schicht fehlt." }, { status: 400 });
  if (reason.length < 3) {
    return NextResponse.json({ error: "Bitte begründe die Korrektur kurz." }, { status: 400 });
  }
  if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return NextResponse.json({ error: "Bitte gültige Start- und Endzeit angeben (Ende nach Start)." }, { status: 400 });
  }
  if (end.getTime() - start.getTime() > 16 * 3600_000) {
    return NextResponse.json({ error: "Die Zeit ist zu lang (max. 16 Stunden)." }, { status: 400 });
  }
  if (end.getTime() > Date.now() + 60_000) {
    return NextResponse.json({ error: "Eine Korrektur liegt nie in der Zukunft." }, { status: 400 });
  }
  const gross = Math.round((end.getTime() - start.getTime()) / 60000);
  const breakMinutes = Number.isFinite(breakRaw) && breakRaw >= 0 ? Math.min(Math.round(breakRaw), gross) : 0;

  const groups = await companyShifts(company);
  let owner: { email: string; name: string } | null = null;
  let original: Shift | null = null;
  let all: Shift[] = [];
  for (const g of groups) {
    const hit = g.shifts.find((s) => s.id === shiftId);
    if (hit) {
      owner = { email: g.email, name: g.name };
      original = hit;
      all = g.shifts;
      break;
    }
  }
  if (!owner || !original) {
    return NextResponse.json({ error: "Schicht in deiner Firma nicht gefunden." }, { status: 404 });
  }
  if (ownCase(company, user.email, owner.email)) return NextResponse.json({ error: OWN_CASE_TEXT }, { status: 403 });
  if (original.approval?.status !== "freigegeben") {
    return NextResponse.json(
      { error: "Diese Schicht ist noch nicht freigegeben — eine Korrektur braucht es erst nach der Freigabe." },
      { status: 409 },
    );
  }
  // Die Kette zeigt immer auf den jüngsten gültigen Stand.
  const { effectiveApproved } = await import("@/lib/approval");
  const effective = effectiveApproved(all);
  const current = effective.find((s) => s.id === original!.id || s.correctsShiftId === original!.id);
  const target = current && current.correctsShiftId === original.id ? current.id : original.id;

  const now = new Date().toISOString();
  const fix: Shift = {
    id: crypto.randomUUID(),
    userEmail: owner.email.toLowerCase(),
    companyId: company.id,
    status: "done",
    startAt: start.toISOString(),
    endAt: end.toISOString(),
    breaks: [],
    drives: [],
    label: original.label,
    note: `Korrektur: ${reason}`,
    breakMinutesFixed: breakMinutes > 0 ? breakMinutes : undefined,
    correctsShiftId: target,
    correctionReason: reason,
    correctedBy: user.email.toLowerCase(),
    createdAt: now,
  };
  fix.approval = {
    status: "freigegeben",
    by: user.email,
    byName: user.name,
    at: now,
    comment: reason,
    digest: shiftTimeDigest(fix),
    snapshot: approvalSnapshot(fix),
  };
  await putJson(shiftPath(owner.email, fix.id), fix);
  await logShiftEvent(
    { email: user.email, name: user.name },
    fix,
    "time.decide",
    `Korrektur angelegt · ${owner.name} · ersetzt Schicht ${target} · ${fix.approval.snapshot?.netMinutes} Min. netto · Grund: ${reason}`,
  );
  await recordAudit({
    actorEmail: user.email,
    actorName: user.name,
    targetEmail: owner.email,
    action: "time.correct",
    summary: `Korrektur für ${owner.name}: Schicht vom ${berlinDateStr(original.startAt)} ersetzt — „${reason}". Original bleibt lesbar.`,
  });
  if (owner.email.toLowerCase() !== user.email.toLowerCase()) {
    await notifyUser({
      userEmail: owner.email,
      companyId: company.id,
      kind: "time.decision",
      title: "Zeit korrigiert",
      body: `${user.name} hat deine Schicht vom ${berlinDateStr(original.startAt)} korrigiert: „${reason}". Stimmt das nicht, widersprich unter Verdienst.`,
    });
  }
  return NextResponse.json({ ok: true, correction: fix }, { status: 201 });
}
