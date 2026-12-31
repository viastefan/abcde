import { absenceOn } from "@/lib/shift-request";
import { detectSick } from "@/lib/sick-detect";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { chatPath, convoKey, listCompanyMessages, listConversation, markRoomRead, ROOM, roomKey, roomReads } from "@/lib/chat";
import { chatContext, partner, roomList } from "@/lib/chat-people";
import { isClientOf } from "@/lib/client-gate";
import { ownFiles, previewOf } from "@/lib/chat-files";
import { createAnnouncement } from "@/lib/announcements";
import { saveCompanyProfile } from "@/lib/company";
import { chatSettings, talkStop } from "@/lib/chat-safety";
import { notificationPath, notifyUser, settleNotices } from "@/lib/notify";
import { getJson, putJson, updateJson } from "@/lib/store";
import type { AppNotification, ChatEffect, ChatMessage } from "@/lib/types";

/**
 * GET ohne Parameter: Konversations-Übersicht (alle Team-Mitglieder,
 * letzte Nachricht + Ungelesen-Zahl je Person).
 * GET ?with=<email>: der Verlauf mit dieser Person.
 */
export async function GET(req: Request) {
  const ctx = await chatContext({ clients: true });
  if ("error" in ctx) return ctx.error;
  const { me, company, people } = ctx;
  if (!company) return NextResponse.json({ company: null, me: null, conversations: [], messages: [] });
  const myEmail = me.email.toLowerCase();
  const withParam = new URL(req.url).searchParams.get("with");

  if (withParam) {
    const room = withParam.startsWith(ROOM);
    const person = room ? (await roomList({ people, me, company })).find((r) => r.email === withParam) : partner(ctx, withParam);
    if (!person) return NextResponse.json({ error: "Person nicht im Team gefunden." }, { status: 404 });
    const { blocked } = await chatSettings(company.id, myEmail);
    const messages = (await listConversation(company.id, room ? roomKey(withParam) : convoKey(myEmail, person.email))).filter((m) => !room || !blocked.includes(m.fromEmail));
    return NextResponse.json({
      company: { id: company.id, name: company.name },
      me: { email: myEmail, name: me.name },
      partner: person,
      ...(blocked.includes(person.email) ? { blocked: true } : {}),
      messages,
    });
  }

  const [every, rooms, reads, settings] = await Promise.all([listCompanyMessages(company.id), roomList({ people, me, company }), roomReads(company.id, myEmail), chatSettings(company.id, myEmail)]);
  const gone = new Set(settings.blocked);
  // Wer blockiert ist, zählt nirgends mehr: keine Vorschau, kein Punkt.
  const all = every.filter((m) => !gone.has(m.fromEmail));
  const groups = rooms.map((r) => {
    const key = roomKey(r.email);
    const thread = all.filter((m) => m.convoKey === key);
    const last = thread[thread.length - 1];
    const seen = reads[r.email] || me.createdAt || "";
    return {
      person: r,
      lastMessage: last ? { body: previewOf(last), createdAt: last.createdAt, fromEmail: last.fromEmail, fromName: last.fromName } : undefined,
      unread: thread.filter((m) => m.fromEmail !== myEmail && m.createdAt > seen).length,
    };
  });
  const direct = people
    // Auftraggeber stehen bei der Leitung erst da, wenn es ein Gespräch gibt.
    .filter((p) => p.email !== myEmail && (!p.client || all.some((m) => m.convoKey === convoKey(myEmail, p.email))))
    .map((p) => {
      const key = convoKey(myEmail, p.email);
      const thread = all.filter((m) => m.convoKey === key);
      const last = thread[thread.length - 1];
      const unread = thread.filter((m) => m.toEmail === myEmail && !m.readAt).length;
      return {
        person: p,
        ...(gone.has(p.email) ? { blocked: true } : {}),
        lastMessage: last && !gone.has(p.email)
          ? { body: previewOf(last), createdAt: last.createdAt, fromEmail: last.fromEmail }
          : undefined,
        unread,
      };
    })
    .sort((a, b) => (b.lastMessage?.createdAt || "").localeCompare(a.lastMessage?.createdAt || ""));
  // Gruppen zuerst: so sieht sie auch die App, die nur eine Liste kennt.
  const conversations = [...groups, ...direct];
  const totalUnread = conversations.reduce((sum, c) => sum + c.unread, 0);
  return NextResponse.json({
    company: { id: company.id, name: company.name },
    me: { email: myEmail, name: me.name },
    conversations,
    totalUnread,
    rules: Boolean(settings.rulesAt),
  });
}

/** Nachricht an ein Team-Mitglied schicken. */
/** „Ich bin krank" erkannt: die Person bekommt einen Vorschlag, sonst niemand. */
async function sickHint(company: { id: string }, email: string, text: string) {
  const hit = detectSick(text);
  return hit && !(await absenceOn(company.id, email, hit.from)) ? hit : undefined;
}

export async function POST(req: Request) {
  const ctx = await chatContext({ clients: true });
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
  const to = String(body.toEmail || "").toLowerCase();
  const files = await ownFiles(company.id, me.email.toLowerCase(), to, body.files);
  const lat = Number(body.place?.lat), lng = Number(body.place?.lng);
  const place = body.place && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : undefined;
  if (!text && !files.length && !place) return NextResponse.json({ error: "Nachricht ist leer." }, { status: 400 });
  const effect = EFFECTS.find((e) => e === body.effect);
  const extra = { ...(files.length ? { files } : {}), ...(place ? { place } : {}), ...(effect ? { effect } : {}) };
  const short = previewOf({ body: text, ...extra });
  // Team-Rundnachricht (Bündel 12, nur Admins): geht als Hinweis an alle
  // Mitglieder — sichtbar in Hinweise + Chat-Badges der Empfänger.
  if (body.broadcast === true) {
    if (me.role !== "lead") {
      return NextResponse.json({ error: "Rundnachrichten schreiben nur Admins." }, { status: 403 });
    }
    const targets = ctx.people.filter((p) => p.email !== me.email.toLowerCase() && !p.client);
    if (!text) return NextResponse.json({ error: "Nachricht ist leer." }, { status: 400 });
    // Die Ansage bleibt stehen, mit Lesebestätigung je Person (lib/announcements.ts).
    const announcement = await createAnnouncement({ companyId: company.id, fromEmail: me.email.toLowerCase(), fromName: me.name, body: text, to: targets.map((p) => p.email) });
    return NextResponse.json({ ok: true, recipients: targets.length, announcementId: announcement.id }, { status: 201 });
  }
  const target = String(body.toEmail || "");
  if (target.startsWith(ROOM)) {
    const room = (await roomList({ people: ctx.people, me, company })).find((r) => r.email === target);
    if (!room) return NextResponse.json({ error: "Diese Gruppe gibt es nicht oder du bist nicht dabei." }, { status: 404 });
    const from = me.email.toLowerCase();
    const message: ChatMessage = {
      id: randomUUID(),
      companyId: company.id,
      convoKey: roomKey(target),
      fromEmail: from,
      fromName: me.name,
      toEmail: target,
      body: text,
      ...extra,
      createdAt: new Date().toISOString(),
    };
    const quote = (await quoteOf(company.id, message.convoKey, body.replyTo)) || (await aboutNote(me.email, body.noteId));
    if (quote) message.replyTo = quote;
    await putJson(chatPath(company.id, message.convoKey, message.id), message);
    await answered(me.email, body.noteId);
    await markRoomRead(company.id, from, target);
    // Wer mich blockiert hat, bekommt auch aus der Gruppe nichts von mir.
    const others = (room.members || []).filter((m) => m.email !== from);
    const shut = await Promise.all(others.map(async (m) => (await chatSettings(company.id, m.email)).blocked.includes(from)));
    await Promise.all(
      others
        .filter((_, i) => !shut[i])
        .map((m) => notifyUser({ userEmail: m.email, companyId: company.id, kind: "chat.message", title: `${me.name.split(" ")[0]} in ${room.name}`, body: short.length > 140 ? `${short.slice(0, 140)}…` : short , files, ref: { type: "chat", id: message.id, email: target } }).catch(() => undefined)),
    );
    return NextResponse.json({ message, sick: await sickHint(company, from, text) }, { status: 201 });
  }
  const person = partner(ctx, target);
  if (!person) return NextResponse.json({ error: "Person nicht im Team gefunden." }, { status: 404 });
  const myEmail = me.email.toLowerCase();
  const stop = await talkStop(company.id, myEmail, person.email, person.name);
  if (stop) return NextResponse.json({ error: stop, reason: "blocked" }, { status: 403 });
  const message: ChatMessage = {
    id: randomUUID(),
    companyId: company.id,
    convoKey: convoKey(myEmail, person.email),
    fromEmail: myEmail,
    fromName: me.name,
    toEmail: person.email,
    body: text,
    ...extra,
    createdAt: new Date().toISOString(),
  };
  const quote = (await quoteOf(company.id, message.convoKey, body.replyTo)) || (await aboutNote(me.email, body.noteId));
  if (quote) message.replyTo = quote;
  await putJson(chatPath(company.id, message.convoKey, message.id), message);
  await answered(me.email, body.noteId);
  await notifyUser({
    userEmail: person.email,
    companyId: company.id,
    kind: "chat.message",
    title: `Nachricht von ${me.name}`,
    body: short.length > 140 ? `${short.slice(0, 140)}…` : short,
    files,
    ref: { type: "chat", id: message.id, email: myEmail },
  });
  // Der Vorschlag zur Krankmeldung ist fürs Team, nicht für Auftraggeber.
  return NextResponse.json({ message, sick: isClientOf(me, company) ? undefined : await sickHint(company, myEmail, text) }, { status: 201 });
}

const EFFECTS: ChatEffect[] = ["wumms", "laut", "sanft", "konfetti"];
const NOTE = /^[0-9a-f-]{8,64}$/i;
/** Antwort auf eine Meldung („Kerstin hat die Schicht beendet"): sie steht als Zitat über der Nachricht, damit klar ist, worum es geht. */
async function aboutNote(email: string, id: unknown): Promise<ChatMessage["replyTo"] | undefined> {
  if (typeof id !== "string" || !NOTE.test(id)) return undefined;
  // Der Pfad enthält die eigene E-Mail: fremde Meldungen sind so nie erreichbar.
  const n = await getJson<AppNotification>(notificationPath(email, id)).catch(() => null);
  // Bei einer Chat-Nachricht steht das Gespräch schon da, dort genügt das Zitat aus dem Gespräch (replyTo).
  // Eine Ansage hat dieselbe Art, steht aber in keinem Gespräch: sie wird zitiert.
  return n && (n.kind !== "chat.message" || n.ref?.type === "announcement") ? { id: n.id, fromName: n.title, text: n.body.slice(0, 140) } : undefined;
}
async function answered(email: string, id: unknown) {
  if (typeof id !== "string" || !NOTE.test(id)) return;
  const now = new Date().toISOString();
  await updateJson<AppNotification>(notificationPath(email, id), (cur) => (cur ? { ...cur, readAt: cur.readAt || now, repliedAt: now } : undefined)).catch(() => undefined);
}

/** Antwort auf eine Nachricht: nur aus demselben Gespräch, als festgehaltener Ausschnitt. */
async function quoteOf(companyId: string, key: string, id: unknown): Promise<ChatMessage["replyTo"] | undefined> {
  // Kennungen sind UUIDs, in der Demo auch kurze Namen: nur Buchstaben, Ziffern, Bindestrich.
  if (typeof id !== "string" || !/^[\w-]{1,64}$/.test(id)) return undefined;
  const m = await getJson<ChatMessage>(chatPath(companyId, key, id)).catch(() => null);
  if (!m || m.removedAt) return undefined;
  const text = previewOf(m);
  return { id: m.id, fromName: m.fromName, text: text.length > 140 ? `${text.slice(0, 140)}…` : text };
}

/** Konversation als gelesen markieren (alle Nachrichten an mich von dieser Person). */
export async function PATCH(req: Request) {
  const ctx = await chatContext({ clients: true });
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  // Gruppen bekommen einen eigenen Namen, z. B. je Projekt (Stefan, 26.12.2026, 11:00). Leer heißt: wieder der Name des Objekts.
  if (body.action === "name") {
    if (me.role !== "lead") return NextResponse.json({ error: "Gruppen benennt nur die Leitung." }, { status: 403 });
    const room = (await roomList({ people: ctx.people, me, company })).find((r) => r.email === String(body.with || ""));
    if (!room) return NextResponse.json({ error: "Diese Gruppe gibt es nicht oder du bist nicht dabei." }, { status: 404 });
    const name = String(body.name || "").replace(/\s+/g, " ").trim().slice(0, 40);
    const names = { ...(company.roomNames || {}) };
    if (name && name !== room.site) names[room.email] = name; else delete names[room.email];
    await saveCompanyProfile(company, { roomNames: names });
    return NextResponse.json({ ok: true, name: name || room.site || company.name });
  }
  if (String(body.action || "") !== "read") {
    return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
  }
  const withWhom = String(body.with || "");
  // Im Gespräch gelesen heißt auch in den Nachrichten gelesen: vorher blieb derselbe Satz dort und auf „Heute" als neu stehen.
  await settleNotices(me.email, (ref) => ref.type === "chat" && ref.email.toLowerCase() === withWhom.toLowerCase()).catch(() => 0);
  if (withWhom.startsWith(ROOM)) {
    await markRoomRead(company.id, me.email, withWhom);
    return NextResponse.json({ ok: true, marked: 0 });
  }
  const person = partner(ctx, withWhom);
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
