import { absenceOn } from "@/lib/shift-request";
import { detectSick } from "@/lib/sick-detect";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { chatPath, convoKey, listCompanyMessages, listConversation, markRoomRead, ROOM, roomKey, roomReads } from "@/lib/chat";
import { chatContext, partner, roomList } from "@/lib/chat-people";
import { isClientOf } from "@/lib/client-gate";
import { dropFile, ownFiles, previewOf } from "@/lib/chat-files";
import { EDIT_MS, markOf, RETRACT_MS } from "@/lib/chat-mark";
import { createAnnouncement } from "@/lib/announcements";
import { leadsCompany, saveCompanyProfile } from "@/lib/company";
import { chatSettings, talkStop } from "@/lib/chat-safety";
import { listNotifications, notificationPath, notifyUser, settleNotices } from "@/lib/notify";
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
  // Geht es um einen geänderten Einsatz, trägt die Nachricht die kleine Marke „Termin geändert" (feste Regeln, lib/chat-mark.ts).
  const mark = markOf(text);
  const extra = { ...(files.length ? { files } : {}), ...(place ? { place } : {}), ...(effect ? { effect } : {}), ...(mark ? { mark } : {}) };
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
    // Nur wer die Firma führt (Inhaberin oder Admin), nie allein nach der Rolle im Konto (AGENTS.md, Konten und Rechte).
    if (!leadsCompany(me, company)) return NextResponse.json({ error: "Gruppen benennt nur die Leitung." }, { status: 403 });
    const room = (await roomList({ people: ctx.people, me, company })).find((r) => r.email === String(body.with || ""));
    if (!room) return NextResponse.json({ error: "Diese Gruppe gibt es nicht oder du bist nicht dabei." }, { status: 404 });
    const name = String(body.name || "").replace(/\s+/g, " ").trim().slice(0, 40);
    const names = { ...(company.roomNames || {}) };
    if (name && name !== room.site) names[room.email] = name; else delete names[room.email];
    await saveCompanyProfile(company, { roomNames: names });
    return NextResponse.json({ ok: true, name: name || room.site || company.name });
  }
  // Eigene Nachricht ändern oder zurückziehen (Stefan, 02.01.2027).
  if (body.action === "edit" || body.action === "retract") return ownMessage(ctx, company, me, body);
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

type Ctx = Exclude<Awaited<ReturnType<typeof chatContext>>, { error: unknown }>;

/**
 * Eigene Nachricht ändern (`edit`, nur Text, 15 Minuten lang) oder zurückziehen (`retract`, 24 Stunden lang).
 * Nur die Person selbst, nur im eigenen Gespräch, nie eine von der Leitung entfernte. Geändert steht klein „bearbeitet" dabei,
 * zurückgezogen bleibt die Blase als „Nachricht zurückgezogen" stehen: niemand soll sich fragen, ob da etwas war.
 */
async function ownMessage(ctx: Ctx, company: NonNullable<Ctx["company"]>, me: Ctx["me"], body: Record<string, unknown>) {
  const withWhom = String(body.with || "");
  const id = String(body.id || "");
  if (!/^[\w-]{1,64}$/.test(id)) return NextResponse.json({ error: "Nachricht fehlt." }, { status: 400 });
  const mine = me.email.toLowerCase();
  const room = withWhom.startsWith(ROOM);
  let key: string;
  if (room) {
    const hit = (await roomList({ people: ctx.people, me, company })).find((r) => r.email === withWhom);
    if (!hit) return NextResponse.json({ error: "Diese Gruppe gibt es nicht oder du bist nicht dabei." }, { status: 404 });
    key = roomKey(withWhom);
  } else {
    const person = partner(ctx, withWhom);
    if (!person) return NextResponse.json({ error: "Person nicht im Team gefunden." }, { status: 404 });
    key = convoKey(mine, person.email);
  }
  const path = chatPath(company.id, key, id);
  const before = await getJson<ChatMessage>(path).catch(() => null);
  if (!before) return NextResponse.json({ error: "Diese Nachricht gibt es nicht mehr." }, { status: 404 });
  if (before.fromEmail !== mine) return NextResponse.json({ error: "Das ist nicht deine Nachricht." }, { status: 403 });
  if (before.removedAt || before.retractedAt) return NextResponse.json({ error: "Diese Nachricht gibt es nicht mehr." }, { status: 409 });
  const age = Date.now() - Date.parse(before.createdAt);
  const now = new Date().toISOString();
  const others = room ? (await roomList({ people: ctx.people, me, company })).find((r) => r.email === withWhom)?.members?.map((m) => m.email).filter((e) => e !== mine) || [] : [before.toEmail];
  const oldShort = previewOf(before).slice(0, 139);
  /** Der alte Wortlaut steht sonst noch in den Mitteilungen der anderen (und auf „Heute"). */
  const rewrite = async (text: string) => {
    await Promise.all(others.map(async (email) => {
      for (const n of await listNotifications(email)) {
        const same = n.ref?.type === "chat" ? n.ref.id === id : n.kind === "chat.message" && Math.abs(Date.parse(n.createdAt) - Date.parse(before.createdAt)) < 60_000 && n.body.startsWith(oldShort);
        if (same) await updateJson<AppNotification>(notificationPath(email, n.id), (cur) => (cur ? { ...cur, body: text.length > 140 ? `${text.slice(0, 140)}…` : text } : undefined));
      }
    })).catch(() => undefined);
  };

  if (body.action === "edit") {
    const text = typeof body.body === "string" ? body.body.trim().slice(0, 2000) : "";
    if (!text) return NextResponse.json({ error: "Nachricht ist leer." }, { status: 400 });
    if (!before.body) return NextResponse.json({ error: "Nur Text lässt sich ändern." }, { status: 400 });
    if (age > EDIT_MS) return NextResponse.json({ error: "Ändern geht nur in den ersten 15 Minuten.", reason: "too-late" }, { status: 409 });
    if (text === before.body) return NextResponse.json({ message: before });
    const mark = markOf(text);
    const message = await updateJson<ChatMessage>(path, (cur) => {
      if (!cur || cur.removedAt || cur.retractedAt) return undefined;
      const { mark: _m, ...rest } = cur;
      void _m;
      return { ...rest, body: text, editedAt: now, ...(mark ? { mark } : {}) };
    });
    await rewrite(text);
    return NextResponse.json({ message });
  }

  if (age > RETRACT_MS) return NextResponse.json({ error: "Zurückziehen geht nur am ersten Tag.", reason: "too-late" }, { status: 409 });
  let files: string[] = [];
  const message = await updateJson<ChatMessage>(path, (cur) => {
    if (!cur || cur.removedAt || cur.retractedAt) return undefined;
    files = (cur.files || []).map((f) => f.id);
    const { files: _f, place: _p, effect: _e, mark: _m, replyTo: _r, editedAt: _d, ...rest } = cur;
    void _f; void _p; void _e; void _m; void _r; void _d;
    // `removedAt` dazu: Web und Android zeigen damit schon heute eine ruhige Blase statt einer leeren, das iPhone liest `retractedAt`.
    return { ...rest, body: "", retractedAt: now, removedAt: now };
  });
  for (const f of files) await dropFile(company.id, f).catch(() => undefined);
  // Auch in den Antworten darauf stand der Wortlaut noch als Zitat.
  for (const m of await listConversation(company.id, key)) {
    if (m.replyTo?.id === id) await updateJson<ChatMessage>(chatPath(company.id, key, m.id), (cur) => (cur?.replyTo ? { ...cur, replyTo: { ...cur.replyTo, text: "Nachricht zurückgezogen" } } : undefined)).catch(() => undefined);
  }
  await rewrite("Nachricht zurückgezogen");
  return NextResponse.json({ message });
}
