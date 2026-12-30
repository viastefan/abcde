import { NextResponse } from "next/server";
import { findUser } from "./auth";
import { ROOM, roomsFor } from "./chat";
import { isClientOf } from "./client-gate";
import { companyMembers, companyOfUser, leadsCompany } from "./company";
import { currentUser } from "./session";
import type { Company, StoredUser } from "./types";

/** Wer mit wem schreiben darf: gemeinsam für Nachrichten und Anhänge. */
export type Person = { name: string; email: string; role: string; /** Auftraggeber: schreibt nur mit der Leitung, nie in Gruppen. */ client?: boolean; avatarUrl?: string; /** Gruppe: Objektname und wer drin ist. */ site?: string; members?: { name: string; email: string; avatarUrl?: string }[] };

/**
 * `clients: true` nur für die Direkt-Nachrichten (api/chat, Anhänge, Melden/Blockieren): Auftraggeber sehen dort genau die
 * Leitung ihrer Firma, die Leitung auch ihre Auftraggeber (M20, 30.12.2026). Alles andere bleibt Team: ohne die Angabe
 * bekommt ein Auftraggeber keine Firma, und niemand sieht Auftraggeber in der Liste.
 */
export async function chatContext(opts: { clients?: boolean } = {}) {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  // Team-Chat = interne Mitglieder. Auftraggeber stehen nicht darin und kommen auch selbst nicht hinein:
  // vorher las und schrieb ein Kunde im Team-Raum mit (Konten-Prüfung, 22.12.2026).
  const client = Boolean(company) && isClientOf(me, company);
  if (!company || (client && !opts.clients)) return { company: null as null, me, people: [] as Person[] };
  const owner = await findUser(company.ownerEmail);
  const members = await companyMembers(company.id);
  const seesClients = opts.clients && leadsCompany(me, company);
  const person = (m: StoredUser, extra: Partial<Person> = {}): Person => ({ name: m.name, email: m.email.toLowerCase(), role: m.role, avatarUrl: m.avatarUrl, ...extra });
  const people: Person[] = [
    ...(owner ? [person(owner)] : []),
    ...members
      .filter((m) => (client ? m.memberRole === "admin" : (m.memberRole || "worker") !== "client" || seesClients))
      .filter((m) => m.email.toLowerCase() !== company.ownerEmail.toLowerCase())
      .map((m) => person(m, m.memberRole === "client" ? { client: true, role: "client" } : {})),
  ];
  return { company, me, people };
}

export async function roomList(ctx: { people: Person[]; me: StoredUser; company: Company }): Promise<Person[]> {
  // Gruppen sind nur für das Team: Auftraggeber sehen keine und stehen in keiner.
  if (isClientOf(ctx.me, ctx.company)) return [];
  const team = ctx.people.filter((p) => !p.client);
  const rooms = await roomsFor(ctx.company, ctx.me, team.map((p) => p.email), (e) => team.find((p) => p.email === e)?.role === "lead");
  return rooms.map((r) => ({
    name: r.name,
    email: r.id,
    role: "room",
    ...(r.site ? { site: r.site } : {}),
    members: team.filter((p) => r.members.includes(p.email)).map(({ name, email, avatarUrl }) => ({ name, email, avatarUrl })),
  }));
}

export function partner(ctx: { people: Person[]; me: { email: string } }, email: string): Person | undefined {
  const lower = email.toLowerCase();
  if (lower === ctx.me.email.toLowerCase()) return undefined;
  return ctx.people.find((p) => p.email === lower);
}

/** Darf ich dieser Person oder Gruppe schreiben? */
export async function mayTalk(ctx: { people: Person[]; me: StoredUser; company: Company | null }, target: string): Promise<boolean> {
  if (!ctx.company) return false;
  if (target.startsWith(ROOM)) return (await roomList({ people: ctx.people, me: ctx.me, company: ctx.company })).some((r) => r.email === target);
  return Boolean(partner(ctx, target));
}
