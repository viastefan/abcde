/**
 * Admin-Protokoll (Bündel 13, Prüfsicherheit): Die fälschungssichere
 * Sicht auf einen Monat — Ketten-Status (nachgerechnet), die letzten
 * Protokoll-Einträge und je Schicht die Fakten, die einen Arbeits-
 * nachweis belastbar machen: Start-Zeiten, Start-Orte, Datensatz-
 * Version, Inhalts-Prüfsumme, Freigabe und Unterschriften. Änderungen
 * an einer Schicht erhöhen ihre Version und verändern ihre Prüfsumme —
 * und die Schicht-Ereignisse selbst stehen in der Kette.
 */
import { belongsTo } from "@/lib/workdata";
import { NextResponse } from "next/server";
import { verifyApproval } from "@/lib/approval";
import { listAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { listProtocol, recordDigest, shiftChain, verifyProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { getVersionedJson, listPaths } from "@/lib/store";
import { validMonth } from "@/lib/teamstats";
import type { Shift } from "@/lib/types";

const enc = (email: string) => encodeURIComponent(email.toLowerCase());

const berlinDate = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));

export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
  const month =
    validMonth(new URL(req.url).searchParams.get("month")) ||
    berlinDate(new Date().toISOString()).slice(0, 7);

  const members = await companyMembers(company.id);
  const owner = company.ownerEmail.toLowerCase() === me.email.toLowerCase() ? me : await findUser(company.ownerEmail);
  const people = [
    ...(owner ? [owner] : []),
    ...members.filter((m) => m.email.toLowerCase() !== company.ownerEmail.toLowerCase()),
  ];

  const all = await listProtocol(company.id, 100_000);
  const shifts: unknown[] = [];
  for (const person of people) {
    const paths = await listPaths(`tmax/shifts/${enc(person.email)}/`);
    for (const path of paths) {
      if (!path.endsWith(".json") || path.includes("/story/")) continue;
      const versioned = await getVersionedJson<Shift>(path);
      if (!versioned) continue;
      const s = versioned.data;
      if (!(await belongsTo(company.id, person.email, s))) continue;
      if (berlinDate(s.startAt).slice(0, 7) !== month) continue;
      shifts.push({
        id: s.id,
        userEmail: person.email.toLowerCase(),
        userName: person.name,
        label: s.label,
        status: s.status,
        startAt: s.startAt,
        endAt: s.endAt,
        startGeo: s.startGeo,
        endGeo: s.endGeo,
        geoFlag: s.geoFlag,
        lateEntry: s.lateEntry || false,
        offline: s.offline || false,
        version: versioned.version,
        digest: recordDigest(s).slice(0, 12),
        approval: s.approval
          ? { status: s.approval.status, byName: s.approval.byName || s.approval.by, at: s.approval.at }
          : null,
        // Freigabe-Prüfung (Sicherheits-Runde): stimmt der Datensatz noch
        // mit dem freigegebenen Schnappschuss überein?
        approvalCheck: verifyApproval(s),
        // Steht der jetzige Stand auch in der Kette? Sonst hat jemand am Datensatz vorbei geändert.
        chainCheck: shiftChain(all, s),
        correctsShiftId: s.correctsShiftId || null,
        employeeSignedAt: s.employeeSignature?.signedAt || null,
        customerSignedAt: s.signature?.signedAt || null,
      });
    }
  }
  (shifts as { startAt: string }[]).sort((a, b) => b.startAt.localeCompare(a.startAt));

  const chain = await verifyProtocol(company.id);
  const entries = all.slice(0, 60);
  const audit = (await listAudit({ companyId: company.id, emails: people.map((p) => p.email) }, 200)).filter((a) => a.at.slice(0, 7) === month).slice(0, 60);

  return NextResponse.json({ month, company: { id: company.id, name: company.name }, chain, entries, shifts, audit });
}
