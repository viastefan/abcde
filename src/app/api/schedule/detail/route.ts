import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers, employersOf } from "@/lib/company";
import { loadObjectFile } from "@/lib/objectfile";
import { companyTasks } from "@/lib/plans";
import { currentUser } from "@/lib/session";
import { absenceOn, employerOf, plannedByLead, readEntry } from "@/lib/shift-request";
import { getSite } from "@/lib/sites";
import { getJson } from "@/lib/store";
import { taskProgress, type Shift } from "@/lib/types";
import { belongsTo, entriesAt, shiftsAt } from "@/lib/workdata";
import { loadPerson, planHints, planningSettings } from "@/lib/assignment";

const berlinDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(iso));
const same = (a?: string, b?: string) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();

/**
 * Alles zu einem Einsatz: Arbeitgeber, Objekt mit Bild und Adresse, Aufgaben,
 * Kolleginnen und Kollegen am selben Ort, Stand der Zeit, Anfragen.
 * ?id=<Einsatz> (eigener) · &email=<Person> (Leitung) · ?shiftId=<Schicht>
 */
export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const q = new URL(req.url).searchParams;
  const gone = () => NextResponse.json({ error: "Diesen Einsatz gibt es nicht mehr." }, { status: 404 });
  const other = (q.get("email") || "").trim().toLowerCase();
  const foreign = Boolean(other && other !== me.email.toLowerCase());

  let entry = null as Awaited<ReturnType<typeof readEntry>> extends infer T ? (T extends { entry: infer E } ? E | null : null) : never;
  let person = me;
  let shift: Shift | null = null;
  const shiftId = q.get("shiftId") || "";
  // Alles, was nicht aufeinander wartet, läuft gleichzeitig (Stefan, 26.12.2026: „viel zu lange Ladezeit").
  const leadSoon = adminCompanyOf(me);
  leadSoon.catch(() => undefined);
  if (shiftId) {
    if (!/^[\w-]{1,80}$/.test(shiftId)) return gone();
    shift = await getJson<Shift>(`tmax/shifts/${encodeURIComponent(me.email.toLowerCase())}/${shiftId}.json`);
    if (!shift) return gone();
  } else {
    const found = await readEntry(foreign ? other : me.email, q.get("id") || "");
    if (!found) return gone();
    entry = found.entry;
    person = found.person;
  }

  // Fremde Einsätze sieht nur die Leitung, und nur die der eigenen Firma.
  const lead = await leadSoon;
  if (foreign && (!lead || !entry || !(await belongsTo(lead.id, other, entry)) || (await employerOf(person, { companyId: lead.id }))?.id !== lead.id)) return gone();
  const company = foreign ? lead : await employerOf(me, entry || shift || {});

  const place = (entry?.label || entry?.title || shift?.label || "").trim();
  const date = entry?.date || (shift ? berlinDay(shift.startAt) : "");
  const mail = person.email.toLowerCase();
  const site = company?.sites?.find((s) => same(s.name, place)) || null;

  const [record, file, tasksAll, members, owner, absence, employers] = await Promise.all([
    company && place ? getSite(company.id, place).catch(() => null) : null,
    company && site ? loadObjectFile(company, site).catch(() => null) : null,
    company ? companyTasks(company.id).catch(() => []) : [],
    company ? companyMembers(company.id) : [],
    company ? findUser(company.ownerEmail) : null,
    company && entry ? absenceOn(company.id, mail, date) : null,
    foreign ? [] : employersOf(me),
  ]);

  // Wer ist noch da: gleicher Ort, gleicher Tag, nur Team (keine Auftraggeber).
  const team = [...(owner ? [owner] : []), ...members.filter((m) => m.memberRole !== "client" && m.email.toLowerCase() !== company?.ownerEmail)];
  const mineSoon = !shift && company && place ? shiftsAt(company.id, foreign ? mail : me.email) : null;
  mineSoon?.catch(() => undefined);
  const crew = company && place
    ? (
        await Promise.all(
          team
            .filter((p) => p.email.toLowerCase() !== mail)
            .map(async (p) => {
              const plan = (await entriesAt(company.id, p.email)).find((e) => e.date === date && same(e.label || e.title, place));
              return plan ? { name: p.name, email: p.email.toLowerCase(), avatarUrl: p.avatarUrl, startTime: plan.startTime, endTime: plan.endTime, admin: p.email.toLowerCase() === company.ownerEmail || p.memberRole === "admin" } : null;
            }),
        )
      ).filter((x): x is NonNullable<typeof x> => Boolean(x))
    : [];

  if (mineSoon) {
    const mine = await mineSoon;
    shift = mine.find((s) => berlinDay(s.startAt) === date && same(s.label, place)) || null;
  }

  // Wunsch nach einer neuen Zeit: was dagegen spricht, sieht die Leitung, bevor sie zustimmt.
  const wish = foreign && lead && entry?.request?.status === "offen" && entry.request.kind === "verschieben" ? entry.request : null;
  const wishHints = wish && entry
    ? planHints(await loadPerson(lead!.id, person), [{ date: wish.date || entry.date, startTime: wish.startTime || entry.startTime, endTime: wish.endTime || entry.endTime }], planningSettings(lead), entry.id)
    : [];

  const h = file?.hints;
  return NextResponse.json({
    entry,
    person: { name: person.name, email: mail, avatarUrl: person.avatarUrl, me: !foreign },
    employer: company
      ? { id: company.id, name: company.name, logoUrl: company.logoUrl, contact: owner ? { name: owner.name, email: owner.email.toLowerCase(), avatarUrl: owner.avatarUrl } : null, own: company.ownerEmail === mail }
      : null,
    severalEmployers: employers.length > 1,
    site: place
      ? {
          id: site?.id,
          name: site?.name || place,
          address: record?.address || site?.address || [site?.street, [site?.zip, site?.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || undefined,
          lat: site?.lat,
          lng: site?.lng,
          imageUrl: record?.imageUrl,
          color: record?.color,
        }
      : null,
    hints: h ? { access: h.access || null, alarmHint: h.alarmHint || null, materials: h.materials || null, todo: h.todo || null, parking: h.parking || null, onSite: h.onSite || null } : null,
    tasks: tasksAll
      .filter((t) => t.date === date && same(t.forEmail, mail) && (!t.siteName || same(t.siteName, place)))
      .map((t) => ({ id: t.id, title: t.title, ...taskProgress(t), areas: t.areas.map((a) => ({ label: a.label, done: a.done })) })),
    crew,
    shift,
    absence: absence ? { id: absence.id, kind: absence.kind, status: absence.status, from: absence.from, to: absence.to } : null,
    planned: entry ? plannedByLead(entry) : false,
    canDecide: foreign && entry?.request?.status === "offen",
    wishHints,
  });
}
