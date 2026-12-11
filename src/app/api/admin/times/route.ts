import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfOwner } from "@/lib/company";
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
  if (!user) return { error: NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 }) };
  if (user.role !== "lead") {
    return { error: NextResponse.json({ error: "Nur für Admins." }, { status: 403 }) };
  }
  const me = await findUser(user.email);
  const company = me ? await companyOfOwner(me.email) : null;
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
  /** Stempel-Standorte der Schicht (Bündel 11) — der Admin sieht je
      Schicht, wo ein- und ausgestempelt wurde. */
  startGeo?: Shift["startGeo"];
  endGeo?: Shift["endGeo"];
  /** Pausenzeit als EIGENE Größe neben der Arbeitszeit (Bündel 3). */
  breakMinutes: number;
  /** Die einzelnen Pausen als feste Einträge (von–bis + Stempel-Standorte). */
  breaks: { startAt: string; endAt?: string; startGeo?: Shift["startGeo"]; endGeo?: Shift["endGeo"] }[];
  offline?: boolean;
  /** Nachtrag-Markierung (Bündel 10): Schicht aus freigegebenem Zeit-Nachtrag. */
  lateEntry?: boolean;
  approval?: Shift["approval"];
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
    const shifts = (await listJson<Shift>(shiftPrefix(person.email))).filter((s) => s.status === "done");
    out.push({ email: person.email, name: person.name, shifts });
  }
  return out;
}

/**
 * Zeit-Freigaben (Masterprompt 9.4): Liste aller abgeschlossenen
 * Schichten der Firma mit ihrem Freigabe-Stand. Filter: ?email=,
 * ?from=YYYY-MM-DD, ?to=YYYY-MM-DD (jeweils optional).
 */
export async function GET(req: Request) {
  const gate = await ownCompany();
  if ("error" in gate) return gate.error;
  const params = new URL(req.url).searchParams;
  const emailFilter = (params.get("email") || "").toLowerCase();
  const from = /^\d{4}-\d{2}-\d{2}$/.test(params.get("from") || "") ? params.get("from")! : null;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(params.get("to") || "") ? params.get("to")! : null;

  const groups = await companyShifts(gate.company);
  const rows: TimeRow[] = [];
  for (const group of groups) {
    if (emailFilter && group.email.toLowerCase() !== emailFilter) continue;
    for (const s of group.shifts) {
      const day = berlinDateStr(s.startAt);
      if (from && day < from) continue;
      if (to && day > to) continue;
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
  const perPerson = new Map<string, { name: string; count: number }>();
  for (const group of groups) {
    for (const shift of group.shifts) {
      if (!wanted.has(shift.id)) continue;
      shift.approval = {
        status: decision,
        by: user.email,
        byName: user.name,
        at: now,
        comment,
      };
      await putJson(shiftPath(group.email, shift.id), shift);
      decided += 1;
      await logShiftEvent(
        { email: user.email, name: user.name },
        shift,
        "time.decide",
        `Zeit ${decision === "freigegeben" ? "freigegeben" : "zurückgeschickt"} · ${group.name} · Schicht ${shift.startAt}${comment ? ` · Hinweis: ${comment}` : ""}`,
      );
      const agg = perPerson.get(group.email) || { name: group.name, count: 0 };
      agg.count += 1;
      perPerson.set(group.email, agg);
    }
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
      });
    }
  }
  return NextResponse.json({ ok: true, decided });
}
