#!/usr/bin/env node
/**
 * Geht Chat, Ansagen, Melden und Blockieren, Formulare, Unfall und Nachrichten so durch, wie die iPhone-App sie benutzt
 * (dieselben Wege, Methoden und Feldnamen wie in ChatView, Announcements, FormsNative, IncidentsNative, InboxView).
 *
 *   BASE=http://localhost:3113 DATA=/tmp/stundello-daten node scripts/chat-check.mjs
 *
 * Nur gegen einen lokalen Server mit SCHIFTA_OTP_DEV_ECHO=1 (die Anmelde-Codes kommen in der Antwort zurück).
 */
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = (process.env.BASE || "http://localhost:3113").replace(/\/$/, "");
const DATA = process.env.DATA || "/tmp/stundello-daten";
if (!/localhost|127\.0\.0\.1/.test(BASE)) { console.error("Nur gegen einen lokalen Server."); process.exit(2); }
let bad = 0, good = 0;
const step = (name, ok, extra = "") => { console.log(`${ok ? "ok    " : "FEHLT "}${name}${extra !== "" ? ` (${extra})` : ""}`); if (ok) good += 1; else bad += 1; };
// Startet der Prüf-Server gerade neu, wird bis zu zwei Minuten gewartet statt abgebrochen.
const net = async (url, init) => {
  for (let i = 0; ; i += 1) {
    try { return await fetch(url, init); } catch (e) { if (i >= 24) throw e; await new Promise((ok) => setTimeout(ok, 5000)); }
  }
};
const call = async (who, method, path, body) => {
  const r = await net(BASE + path, { method, redirect: "manual", headers: { "Content-Type": "application/json", ...(who ? { Cookie: who } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const text = await r.text();
  let d = {}; try { d = JSON.parse(text); } catch { d = { text }; }
  return { s: r.status, d };
};
const stamp = Date.now().toString(36);
// Jede Person sitzt an ihrem eigenen Gerät, wie im echten Leben (wie in anfragen-check.mjs).
let device = 0;
async function person(name, email) {
  device += 1;
  const headers = { "Content-Type": "application/json", "x-forwarded-for": `10.8.${Math.floor(Math.random() * 250)}.${device}` };
  const d = await (await net(`${BASE}/api/auth/code/request`, { method: "POST", headers, body: JSON.stringify({ email }) })).json().catch(() => ({}));
  const r = await net(`${BASE}/api/auth/register`, { method: "POST", headers, body: JSON.stringify({ name, email, code: d.devCode }) });
  if (!r.ok) console.log(`       (Anmelden ${email}: ${r.status})`);
  return (r.headers.get("set-cookie") || "").split(";")[0];
}
const M = Object.fromEntries(["chef", "lena", "omar", "kunde", "fremd"].map((n) => [n, `${n}-08-${stamp}@test.local`]));
const chef = await person("Karin Chefin", M.chef), lena = await person("Lena Kraft", M.lena), omar = await person("Omar Kraft", M.omar), kunde = await person("Klaus Kunde", M.kunde), fremd = await person("Frida Fremd", M.fremd);
const firma = (await call(chef, "POST", "/api/company", { action: "create", name: "Glanz 08" })).d;
await call(fremd, "POST", "/api/company", { action: "create", name: "Andere 08" });
for (const w of [lena, omar, kunde]) await call(w, "POST", "/api/company", { action: "join", code: firma.company?.inviteCode });
const cid = firma.company?.id;
step("Firma mit Team", Boolean(cid), cid);
// Auftraggeber: Rolle direkt in der Testfirma setzen (Mitglieds-Datensatz des Kontos).
try { const f = join(DATA, "tmax", "users", `${encodeURIComponent(M.kunde)}.json`); const u = JSON.parse(readFileSync(f, "utf8")); u.memberRole = "client"; writeFileSync(f, JSON.stringify(u)); } catch (e) { console.log("       (Auftraggeber nicht gesetzt:", e.message + ")"); }

// ── Übersicht und Verlauf
let r = await call(lena, "GET", "/api/chat");
const conv = r.d.conversations || [];
step("Übersicht: Team-Gruppe und Personen", r.s === 200 && conv.some((c) => c.person.email === "room:team" && c.person.role === "room") && conv.some((c) => c.person.email === M.chef));
step("Übersicht: Auftraggeber steht nicht bei der Kraft", !conv.some((c) => c.person.email === M.kunde));
r = await call(lena, "GET", `/api/chat?with=${encodeURIComponent(M.chef)}`);
step("leerer Verlauf", r.s === 200 && Array.isArray(r.d.messages) && !r.d.messages.length);
r = await call(lena, "GET", "/api/chat/safety");
step("Regeln noch offen", r.s === 200 && r.d.rules === false);
r = await call(lena, "POST", "/api/chat/safety", { action: "rules" });
step("Regeln bestätigt", r.s === 200 && (await call(lena, "GET", "/api/chat/safety")).d.rules === true);

// ── Senden
r = await call(lena, "POST", "/api/chat", { toEmail: M.chef, body: "" });
step("leere Nachricht abgelehnt", r.s === 400);
r = await call(lena, "POST", "/api/chat", { toEmail: M.chef, body: "Hallo Karin, der Schlüssel klemmt." });
const first = r.d.message;
step("Text gesendet", r.s === 201 && first?.id && first.fromEmail === M.lena);
r = await call(chef, "GET", "/api/chat");
step("Leitung: 1 ungelesen", r.d.conversations.find((c) => c.person.email === M.lena)?.unread === 1);
r = await call(chef, "PATCH", "/api/chat", { action: "read", with: M.lena });
step("gelesen gemeldet", r.s === 200 && r.d.marked === 1);
r = await call(chef, "GET", "/api/notifications?box=inbox&limit=200");
let hint = (r.d.notifications || []).find((n) => n.kind === "chat.message" && n.ref?.email === M.lena);
step("Hinweis zum gelesenen Gespräch gilt als gelesen", Boolean(hint?.readAt));
r = await call(chef, "POST", "/api/chat", { toEmail: M.lena, body: "Ich schaue es mir an.", replyTo: first.id, effect: "konfetti" });
const answer = r.d.message;
step("Antwort mit Zitat und Effekt", r.s === 201 && answer.replyTo?.id === first.id && answer.effect === "konfetti");
r = await call(lena, "POST", "/api/chat", { toEmail: M.chef, body: "", place: { lat: 48.53, lng: 12.15 } });
step("Standort gesendet", r.s === 201 && r.d.message.place?.lat === 48.53);
r = await call(lena, "POST", "/api/chat", { toEmail: M.fremd, body: "Hallo" });
step("an fremde Firma: nein", r.s === 404, r.s);
r = await call(lena, "POST", "/api/chat", { toEmail: M.kunde, body: "Hallo" });
step("Kraft an Auftraggeber: nein", r.s === 404, r.s);
r = await call(lena, "POST", "/api/chat", { toEmail: M.chef, body: "x".repeat(2500) });
step("Text endet bei 2000 Zeichen (App warnt vorher)", r.d.message?.body.length === 2000);
r = await call(lena, "POST", "/api/chat", { toEmail: M.chef, body: "Ich bin krank und kann heute nicht kommen" });
step("Krank erkannt, nur als Vorschlag", r.s === 201 && /^\d{4}-\d\d-\d\d$/.test(r.d.sick?.from || ""), JSON.stringify(r.d.sick || null));
r = await call(lena, "POST", "/api/absences", { kind: "krank", from: r.d.sick?.from, to: r.d.sick?.to });
step("Vorschlag angenommen: krank gemeldet", r.s < 300, r.s);
r = await call(lena, "POST", "/api/chat", { toEmail: M.chef, body: "Ich bin krank und kann heute nicht kommen" });
step("schon gemeldet: kein zweiter Vorschlag", r.s === 201 && !r.d.sick);

// ── Anhänge in Stücken
const up = async (who, to, name, type, buf, extra = {}) => {
  const id = randomUUID(), size = 3 * 1024 * 1024, total = Math.max(1, Math.ceil(buf.length / size));
  let last;
  for (let i = 0; i < total; i += 1) last = await call(who, "POST", "/api/chat/file", { toEmail: to, upload: id, index: i, total, name, type, data: buf.subarray(i * size, (i + 1) * size).toString("base64"), ...extra });
  return last;
};
r = await up(lena, M.chef, "Foto.jpg", "image/jpeg", Buffer.alloc(3 * 1024 * 1024 + 200_000, 7));
const pic = r.d.file;
step("Foto in zwei Stücken", r.s === 200 && pic?.size === 3 * 1024 * 1024 + 200_000);
r = await up(lena, M.chef, "Sprachnachricht.m4a", "audio/mp4", Buffer.alloc(9000, 3), { secs: 12 });
const voice = r.d.file;
step("Sprachnachricht mit Dauer", voice?.secs === 12);
r = await call(lena, "POST", "/api/chat", { toEmail: M.chef, body: "", files: [pic.id, voice.id] });
const withFiles = r.d.message;
step("Nachricht mit zwei Anhängen", r.s === 201 && withFiles.files?.length === 2);
const file = async (who, id) => (await net(`${BASE}/api/chat/file?id=${id}`, { headers: { Cookie: who } })).status;
step("Leitung öffnet das Foto", (await file(chef, pic.id)) === 200);
step("Omar öffnet es nicht", (await file(omar, pic.id)) === 404);
step("fremde Firma öffnet es nicht", (await file(fremd, pic.id)) === 404);
r = await call(omar, "POST", "/api/chat", { toEmail: M.chef, body: "", files: [pic.id] });
step("fremder Anhang lässt sich nicht mitschicken", r.s === 400);

// ── Gruppe
r = await call(omar, "POST", "/api/chat", { toEmail: "room:team", body: "Moin zusammen" });
const inRoom = r.d.message;
step("Gruppe: gesendet", r.s === 201);
r = await call(lena, "GET", "/api/chat");
step("Gruppe: ungelesen bei Lena", r.d.conversations.find((c) => c.person.email === "room:team")?.unread === 1);
await call(lena, "PATCH", "/api/chat", { action: "read", with: "room:team" });
step("Gruppe: gelesen", (await call(lena, "GET", "/api/chat")).d.conversations.find((c) => c.person.email === "room:team")?.unread === 0);
r = await up(omar, "room:team", "Plan.pdf", "application/pdf", Buffer.from("%PDF-1.4 test"));
await call(omar, "POST", "/api/chat", { toEmail: "room:team", body: "", files: [r.d.file.id] });
step("Gruppe: Lena öffnet die Datei", (await file(lena, r.d.file.id)) === 200);
step("Gruppe: Auftraggeber öffnet sie nicht", (await file(kunde, r.d.file.id)) === 404);
step("Gruppe benennen: Kraft darf nicht", (await call(lena, "PATCH", "/api/chat", { action: "name", with: "room:team", name: "Test" })).s === 403);
r = await call(chef, "PATCH", "/api/chat", { action: "name", with: "room:team", name: "Unser Team" });
step("Gruppe benennen: Leitung", r.s === 200 && r.d.name === "Unser Team");
r = await call(chef, "PATCH", "/api/chat", { action: "name", with: "room:team", name: "" });
step("Gruppe: leer heißt alter Name", r.d.name === "Glanz 08", r.d.name);

// ── Blockieren, melden
r = await call(lena, "POST", "/api/chat/safety", { action: "block", email: M.omar });
step("blockiert", r.s === 200 && r.d.blocked?.includes(M.omar));
step("Blockierter schreibt nicht direkt", (await call(omar, "POST", "/api/chat", { toEmail: M.lena, body: "Hallo" })).s === 403);
step("Blockierter fehlt in der Gruppe", !(await call(lena, "GET", "/api/chat?with=room:team")).d.messages.some((m) => m.fromEmail === M.omar));
r = await call(lena, "POST", "/api/chat/safety", { action: "unblock", email: M.omar });
step("entsperrt", r.s === 200 && !r.d.blocked?.length);
const quoting = (await call(chef, "POST", "/api/chat", { toEmail: "room:team", body: "Bitte nicht so.", replyTo: inRoom.id })).d.message;
step("Antwort auf eine Nachricht der Gruppe", quoting?.replyTo?.text === "Moin zusammen");
r = await call(lena, "POST", "/api/chat/safety", { action: "report", with: "room:team", messageId: inRoom.id, reason: "unpassend", note: "Test" });
step("gemeldet, Leitung entscheidet", r.s === 200 && r.d.support === false);
r = await call(chef, "GET", "/api/chat/safety");
const rep = (r.d.reports || []).find((x) => x.status === "offen");
step("Leitung sieht die Meldung", Boolean(rep) && rep.byName === "Lena Kraft" && rep.reason === "unpassend");
step("Omar sieht sie nicht", !(await call(omar, "GET", "/api/chat/safety")).d.reports?.length);
step("Kraft entscheidet nicht", (await call(lena, "POST", "/api/chat/safety", { action: "decide", id: rep.id, remove: true })).s === 403);
r = await call(chef, "POST", "/api/chat/safety", { action: "decide", id: rep.id, remove: true });
step("Leitung entfernt", r.s === 200);
r = await call(omar, "GET", "/api/chat?with=room:team");
step("Zitat der entfernten Nachricht nennt den Wortlaut nicht mehr", r.d.messages.find((m) => m.id === quoting.id)?.replyTo?.text === "Nachricht entfernt", r.d.messages.find((m) => m.id === quoting.id)?.replyTo?.text);
step("Nachricht ist bei allen entfernt", r.d.messages.find((m) => m.id === inRoom.id)?.removedAt && r.d.messages.find((m) => m.id === inRoom.id)?.body === "");

// ── Ansagen
step("Ansage: Kraft darf nicht schreiben", (await call(lena, "POST", "/api/chat/ansagen", { action: "neu", body: "x" })).s === 403);
r = await call(chef, "GET", "/api/chat/ansagen");
step("Ansagen: Leitung sieht Auswahl", r.d.lead === true && r.d.people?.length >= 2 && Array.isArray(r.d.sites));
step("Ansagen: Auftraggeber steht nicht in der Auswahl", !(r.d.people || []).some((p) => p.email === M.kunde));
r = await call(chef, "POST", "/api/chat/ansagen", { action: "neu", body: "Morgen beginnt es um 9.", title: "Später Start", important: true, options: ["Ja", "Nein"] });
const annId = r.d.id;
step("Ansage gesendet", r.s === 201 && r.d.recipients >= 2, r.d.recipients);
r = await call(lena, "GET", "/api/chat/ansagen");
let a = r.d.items?.find((x) => x.id === annId);
step("Ansage bei Lena, offen, mit Antworten", a?.needsMe === true && !a.readAt && a.options?.length === 2 && a.read === undefined);
const annNote = async () => (await call(lena, "GET", "/api/notifications?box=inbox&limit=200")).d.notifications?.find((n) => n.ref?.type === "announcement" && n.ref.id === annId);
hint = await annNote();
step("Hinweis zur Ansage führt zur Ansage und ist neu", Boolean(hint) && !hint.readAt);
r = await call(lena, "POST", "/api/chat/ansagen", { id: annId, choice: 0 });
step("beantwortet", r.s === 200);
step("Hinweis zur bestätigten Ansage gilt als gelesen", Boolean((await annNote())?.readAt));
a = (await call(chef, "GET", "/api/chat/ansagen")).d.items.find((x) => x.id === annId);
step("Leitung sieht Antwort und Offene", a.read?.some((x) => x.email === M.lena && x.choice === 0) && a.open?.some((x) => x.email === M.omar));
r = await call(chef, "POST", "/api/chat/ansagen", { action: "erinnern", id: annId });
step("erinnern antwortet verständlich", (r.s === 200 && r.d.reminded > 0) || (r.s === 409 && r.d.error), r.s);
r = await call(chef, "POST", "/api/chat/ansagen", { action: "neu", body: "Nur für Omar", people: [M.omar], publishAt: new Date(Date.now() + 86_400_000).toISOString() });
const plan = r.d.id;
step("geplante Ansage", r.d.planned === true);
step("geplante sieht das Team noch nicht", !(await call(omar, "GET", "/api/chat/ansagen")).d.items.some((x) => x.id === plan));
await call(chef, "POST", "/api/chat/ansagen", { action: "jetzt", id: plan });
step("jetzt gesendet: Omar ja, Lena nein", (await call(omar, "GET", "/api/chat/ansagen")).d.items.some((x) => x.id === plan) && !(await call(lena, "GET", "/api/chat/ansagen")).d.items.some((x) => x.id === plan));
await call(chef, "POST", "/api/chat/ansagen", { action: "zurueckziehen", id: plan });
step("zurückgezogen", !(await call(omar, "GET", "/api/chat/ansagen")).d.items.some((x) => x.id === plan));
r = await call(chef, "POST", "/api/chat/ansagen", { action: "neu", body: "Alt", until: "2020-01-01" });
step("Gültig bis in der Vergangenheit: nein", r.s === 400);

// ── Formulare
r = await call(chef, "GET", "/api/forms");
step("Formulare: Vorlagen für die Leitung", r.d.me?.role === "lead" && r.d.builtins?.length > 0);
const key = r.d.builtins[0].key;
r = await call(chef, "POST", "/api/forms", { action: "adopt", builtinKey: key });
const tpl = r.d.template;
step("Vorlage übernommen", r.s === 201 && tpl?.fields.length > 0);
step("zweimal übernehmen: Meldung", (await call(chef, "POST", "/api/forms", { action: "adopt", builtinKey: key })).s === 400);
step("Kraft übernimmt nicht", (await call(lena, "POST", "/api/forms", { action: "adopt", builtinKey: key })).s === 403);
r = await call(chef, "POST", "/api/forms", { action: "template", name: "Schlüssel-Übergabe", fields: [{ label: "An wen?", type: "text", options: "", required: true }, { label: "Zustand", type: "select", options: "Gut, Schlecht", required: false }, { label: "Erledigt", type: "checkbox", options: "", required: false }] });
const own = r.d.template;
step("eigene Vorlage", r.s === 201 && own.fields[1].options?.length === 2);
r = await call(lena, "POST", "/api/forms", { action: "submit", templateId: own.id, values: { [own.fields[0].id]: "" } });
step("Pflichtfeld fehlt: Meldung", r.s === 400, r.d.error);
r = await call(lena, "POST", "/api/forms", { action: "submit", templateId: own.id, site: "Praxis", values: { [own.fields[0].id]: "Omar", [own.fields[1].id]: "Gut", [own.fields[2].id]: true } });
step("eingereicht", r.s === 201 && r.d.submission.values[own.fields[2].id] === "Ja" && Object.values(r.d.submission.values).every((v) => typeof v === "string"));
step("Leitung sieht es, Omar nicht", (await call(chef, "GET", "/api/forms")).d.submissions.length === 1 && !(await call(omar, "GET", "/api/forms")).d.submissions.length);
r = await call(chef, "PATCH", "/api/forms", { action: "active", id: own.id, active: false });
step("ausgeblendet", r.s === 200 && r.d.template.active === false);
step("ausgeblendete lässt sich nicht einreichen", (await call(lena, "POST", "/api/forms", { action: "submit", templateId: own.id, values: {} })).s === 404);
r = await call(chef, "PATCH", "/api/forms", { action: "delete", id: own.id });
step("Vorlage gelöscht, Antworten bleiben", r.s === 200 && (await call(chef, "GET", "/api/forms")).d.submissions.length === 1);
step("Auftraggeber reicht nichts ein", (await call(kunde, "POST", "/api/forms", { action: "submit", templateId: tpl.id, values: {} })).s === 403);

// ── Unfall
step("Unfall ohne Text: Meldung", (await call(lena, "POST", "/api/incidents", { kind: "unfall" })).s === 400);
const dot = "data:image/jpeg;base64," + Buffer.alloc(400, 1).toString("base64");
r = await call(lena, "POST", "/api/incidents", { kind: "unfall", occurredAt: new Date(Date.now() - 3_600_000).toISOString(), description: "Auf der Treppe ausgerutscht", photos: [dot, dot], witnesses: "Omar", injury: "Handgelenk", severity: "mittel", care: "arzt", unfit: true, insurance: "AOK", careName: "Dr. Test", place: "Treppe" });
const inc = r.d.incident;
step("Unfall gemeldet mit Fotos", r.s === 201 && inc.photoCount === 2);
r = await call(chef, "GET", "/api/incidents");
step("Leitung sieht ihn", r.d.me?.role === "lead" && r.d.incidents.some((i) => i.id === inc.id));
step("Omar sieht ihn nicht", !(await call(omar, "GET", "/api/incidents")).d.incidents.length && (await call(omar, "GET", `/api/incidents?id=${inc.id}`)).s === 404);
step("fremde Firma auch nicht", (await call(fremd, "GET", `/api/incidents?id=${inc.id}`)).s === 404);
step("Fotos nur beim Öffnen", (await call(lena, "GET", `/api/incidents?id=${inc.id}`)).d.incident.photos?.length === 2);
step("Kraft setzt keinen Stand", (await call(lena, "PATCH", "/api/incidents", { id: inc.id, status: "abgeschlossen" })).s === 403);
r = await call(chef, "PATCH", "/api/incidents", { id: inc.id, status: "versicherung", adminNote: "AZ 12" });
step("Leitung setzt Stand und Notiz", r.s === 200 && r.d.incident.status === "versicherung");
step("Lena sieht Stand und Notiz", (await call(lena, "GET", `/api/incidents?id=${inc.id}`)).d.incident.adminNote === "AZ 12");

// ── Nachrichten
r = await call(chef, "GET", "/api/notifications?box=inbox&limit=200");
const notes = r.d.notifications || [];
step("Nachrichten da, mit Art und Antwort-Ziel", notes.length > 0 && notes.some((n) => n.kind === "chat.message" && n.replyTo === M.lena) && notes.some((n) => n.kind === "incident.new"));
const one = notes.find((n) => n.kind === "chat.message" && n.replyTo === M.lena);
const act = (who, action, ids) => call(who, "PATCH", "/api/notifications", { action, ...(ids ? { ids } : {}) });
const box = async (who, b) => (await call(who, "GET", `/api/notifications?box=${b}&limit=200`)).d.notifications || [];
await act(chef, "read", [one.id]);
step("gelesen", Boolean((await box(chef, "inbox")).find((n) => n.id === one.id)?.readAt));
await act(chef, "unread", [one.id]);
step("wieder ungelesen", !(await box(chef, "inbox")).find((n) => n.id === one.id)?.readAt);
await act(chef, "important", [one.id]);
step("wichtig markiert", (await box(chef, "inbox")).find((n) => n.id === one.id)?.level === "wichtig");
await act(chef, "normal", [one.id]);
step("Markierung weg", !(await box(chef, "inbox")).find((n) => n.id === one.id)?.level);
await act(chef, "archive", [one.id]);
step("im Archiv, nicht im Eingang", (await box(chef, "archive")).some((n) => n.id === one.id) && !(await box(chef, "inbox")).some((n) => n.id === one.id));
await act(chef, "unarchive", [one.id]);
step("zurück im Eingang", (await box(chef, "inbox")).some((n) => n.id === one.id));
r = await call(chef, "POST", "/api/chat", { toEmail: M.lena, body: "Aus der Nachricht geantwortet", noteId: one.id, replyTo: one.ref?.id });
step("aus der Nachricht geantwortet", r.s === 201 && Boolean((await box(chef, "inbox")).find((n) => n.id === one.id)?.repliedAt));
step("fremde Nachricht lässt sich nicht ändern", (await act(lena, "archive", [one.id])).s === 404);
r = await act(chef, "readAll");
step("alle gelesen", r.s === 200 && r.d.unread === 0);
await act(chef, "archiveRead");
step("gelesene ins Archiv", !(await box(chef, "inbox")).length && (await box(chef, "archive")).length > 0);
step("ohne Anmeldung: 401", (await call("", "GET", "/api/chat")).s === 401 && (await call("", "GET", "/api/notifications")).s === 401 && (await call("", "GET", "/api/incidents")).s === 401);

// ── Auftraggeber
r = await call(kunde, "GET", "/api/chat");
const own2 = r.d.conversations || [];
step("Auftraggeber: nur die Leitung, keine Gruppe", own2.length === 1 && own2[0].person.email === M.chef, own2.map((c) => c.person.email.split("-")[0]).join(","));
step("Auftraggeber schreibt der Leitung", (await call(kunde, "POST", "/api/chat", { toEmail: M.chef, body: "Guten Tag" })).s === 201);
step("Auftraggeber: keine Ansagen", (await call(kunde, "GET", "/api/chat/ansagen")).d.items?.length === 0 || (await call(kunde, "GET", "/api/chat/ansagen")).s === 403, (await call(kunde, "GET", "/api/chat/ansagen")).s);

console.log(`\n${good} in Ordnung, ${bad} nicht.`);
process.exit(bad ? 1 : 0);
