import { NextResponse } from "next/server";
import { findUser } from "./auth";
import { ROOM, roomsFor } from "./chat";
import { isClientOf } from "./client-gate";
import { companyMembers, companyOfUser } from "./company";
import { currentUser } from "./session";
import type { Company, StoredUser } from "./types";

/** Wer mit wem schreiben darf: gemeinsam für Nachrichten und Anhänge. */
export type Person = { name: string; email: string; role: string; avatarUrl?: string; /** Gruppe: Objektname und wer drin ist. */ site?: string; members?: { name: string; email: string; avatarUrl?: string }[] };

export async function chatContext() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  // Team-Chat = interne Mitglieder. Auftraggeber stehen nicht darin und kommen auch selbst nicht hinein:
  // vorher las und schrieb ein Kunde im Team-Raum mit (Konten-Prüfung, 22.12.2026).
  if (!company || isClientOf(me, company)) return { company: null as null, me, people: [] as Person[] };
  const owner = await findUser(company.ownerEmail);
  const members = await companyMembers(company.id);
  const people: Person[] = [
    ...(owner
      ? [{ name: owner.name, email: owner.email.toLowerCase(), role: owner.role, avatarUrl: owner.avatarUrl }]
      : []),
    ...members
      .filter((m) => (m.memberRole || "worker") !== "client")
      .map((m) => ({ name: m.name, email: m.email.toLowerCase(), role: m.role, avatarUrl: m.avatarUrl })),
  ];
  return { company, me, people };
}

export async function roomList(ctx: { people: Person[]; me: StoredUser; company: Company }): Promise<Person[]> {
  const rooms = await roomsFor(ctx.company, ctx.me, ctx.people.map((p) => p.email), (e) => ctx.people.find((p) => p.email === e)?.role === "lead");
  return rooms.map((r) => ({
    name: r.name,
    email: r.id,
    role: "room",
    ...(r.site ? { site: r.site } : {}),
    members: ctx.people.filter((p) => r.members.includes(p.email)).map(({ name, email, avatarUrl }) => ({ name, email, avatarUrl })),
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
