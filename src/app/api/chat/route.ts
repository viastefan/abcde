import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { chatPath, convoKey, listCompanyMessages, listConversation } from "@/lib/chat";
import { companyMembers, companyOfUser } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { currentUser } from "@/lib/session";
import { putJson } from "@/lib/store";
import type { ChatMessage } from "@/lib/types";

type Person = { name: string; email: string; role: string; avatarUrl?: string };

async function context() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 }) };
  const company = await companyOfUser(me);
  if (!company) return { company: null as null, me, people: [] as Person[] };
  // Team-Chat = interne Mitglieder (ohne Auftraggeber-Clients).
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

function partner(ctx: { people: Person[]; me: { email: string } }, email: string): Person | undefined {
  const lower = email.toLowerCase();
  if (lower === ctx.me.email.toLowerCase()) return undefined;
  return ctx.people.find((p) => p.email === lower);
}

/**
 * GET ohne Parameter: Konversations-Übersicht (alle Team-Mitglieder,
 * letzte Nachricht + Ungelesen-Zahl je Person).
 * GET ?with=<email>: der Verlauf mit dieser Person.
 */
export async function GET(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company, people } = ctx;
  if (!company) return NextResponse.json({ company: null, me: null, conversations: [], messages: [] });
  const myEmail = me.email.toLowerCase();
  const withParam = new URL(req.url).searchParams.get("with");

  if (withParam) {
    const person = partner(ctx, withParam);
    if (!person) return NextResponse.json({ error: "Person nicht im Team gefunden." }, { status: 404 });
    const messages = await listConversation(company.id, convoKey(myEmail, person.email));
    return NextResponse.json({
      company: { id: company.id, name: company.name },
      me: { email: myEmail, name: me.name },
      partner: person,
      messages,
    });
  }

  const all = await listCompanyMessages(company.id);
  const conversations = people
    .filter((p) => p.email !== myEmail)
    .map((p) => {
      const key = convoKey(myEmail, p.email);
      const thread = all.filter((m) => m.convoKey === key);
      const last = thread[thread.length - 1];
      const unread = thread.filter((m) => m.toEmail === myEmail && !m.readAt).length;
      return {
        person: p,
        lastMessage: last
          ? { body: last.body, createdAt: last.createdAt, fromEmail: last.fromEmail }
          : undefined,
        unread,
      };
    })
    .sort((a, b) => (b.lastMessage?.createdAt || "").localeCompare(a.lastMessage?.createdAt || ""));
  const totalUnread = conversations.reduce((sum, c) => sum + c.unread, 0);
  return NextResponse.json({
    company: { id: company.id, name: company.name },
    me: { email: myEmail, name: me.name },
    conversations,
    totalUnread,
  });
}

/** Nachricht an ein Team-Mitglied schicken. */
export async function POST(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) {
    return NextResponse.json(
      { error: "Der Team-Chat läuft über deine Firma — tritt zuerst einer bei oder lege eine an." },
      { status: 400 },
    );
  }
  const body = await req.json().catch(() => ({}));
  const text = typeof body.body === "string" ? body.body.trim().slice(0, 2000) : "";
  if (!text) return NextResponse.json({ error: "Nachricht ist leer." }, { status: 400 });
  // Team-Rundnachricht (Bündel 12, nur Admins): geht als Hinweis an alle
  // Mitglieder — sichtbar in Hinweise + Chat-Badges der Empfänger.
  if (body.broadcast === true) {
    if (me.role !== "lead") {
      return NextResponse.json({ error: "Rundnachrichten schreiben nur Admins." }, { status: 403 });
    }
    const targets = ctx.people.filter((p) => p.email !== me.email.toLowerCase());
    for (const p of targets) {
      await notifyUser({
        userEmail: p.email,
        companyId: company.id,
        kind: "chat.message",
        title: `Team-Nachricht von ${me.name}`,
        body: text.length > 140 ? `${text.slice(0, 140)}…` : text,
      });
    }
    return NextResponse.json({ ok: true, recipients: targets.length }, { status: 201 });
  }
  const person = partner(ctx, String(body.toEmail || ""));
  if (!person) return NextResponse.json({ error: "Person nicht im Team gefunden." }, { status: 404 });
  const myEmail = me.email.toLowerCase();
  const message: ChatMessage = {
    id: randomUUID(),
    companyId: company.id,
    convoKey: convoKey(myEmail, person.email),
    fromEmail: myEmail,
    fromName: me.name,
    toEmail: person.email,
    body: text,
    createdAt: new Date().toISOString(),
  };
  await putJson(chatPath(company.id, message.convoKey, message.id), message);
  await notifyUser({
    userEmail: person.email,
    companyId: company.id,
    kind: "chat.message",
    title: `Nachricht von ${me.name}`,
    body: text.length > 140 ? `${text.slice(0, 140)}…` : text,
  });
  return NextResponse.json({ message }, { status: 201 });
}

/** Konversation als gelesen markieren (alle Nachrichten an mich von dieser Person). */
export async function PATCH(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Keine Firma gefunden." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  if (String(body.action || "") !== "read") {
    return NextResponse.json({ error: "Unbekannte Aktion." }, { status: 400 });
  }
  const person = partner(ctx, String(body.with || ""));
  if (!person) return NextResponse.json({ error: "Person nicht im Team gefunden." }, { status: 404 });
  const myEmail = me.email.toLowerCase();
  const key = convoKey(myEmail, person.email);
  const thread = await listConversation(company.id, key);
  const now = new Date().toISOString();
  let marked = 0;
  for (const m of thread) {
    if (m.toEmail === myEmail && !m.readAt) {
      await putJson(chatPath(company.id, key, m.id), { ...m, readAt: now });
      marked += 1;
    }
  }
  return NextResponse.json({ ok: true, marked });
}
