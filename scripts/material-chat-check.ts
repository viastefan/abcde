/**
 * Prüft die Serverlogik vom 02.01.2027, ohne Server und ohne echte Daten (alles im Arbeitsspeicher):
 *   1. Material: Notiz am Posten, Stufen gemeldet → bestellt → ist da, zurückziehen, wer darf was.
 *   2. Chat: eigene Nachricht ändern und zurückziehen, Marke „Termin geändert", Gruppe benennen nur die Leitung.
 *   3. Nachrichten: eine löschen, alle löschen, zurückholen.
 *
 * Aufruf:  NODE_OPTIONS="--require ./scripts/react-global.cjs" npx tsx scripts/material-chat-check.ts
 * Die Wege sind dieselben wie in der App (`actAs` ruft die Routen mit denselben Prüfungen auf).
 */
process.env.SCHIFTA_DATA_BACKEND = "memory";
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "lokal-nur-zum-pruefen-0123456789abcdef";

import { randomUUID } from "node:crypto";
import { actAs } from "../src/lib/acting";
import { findUser, saveUser } from "../src/lib/auth";
import { markOf, planChangeIn } from "../src/lib/chat-mark";
import { chatPath, convoKey } from "../src/lib/chat";
import { createCompany, joinCompany, saveCompanyProfile } from "../src/lib/company";
import { itemLine } from "../src/lib/materials";
import { listNotifications, notifyUser } from "../src/lib/notify";
import { getJson, putJson } from "../src/lib/store";
import type { ChatMessage, Company, MaterialOrder, SessionUser, StoredUser } from "../src/lib/types";

let bad = 0, good = 0;
const ok = (name: string, yes: boolean, more?: unknown) => { if (yes) good += 1; else bad += 1; console.log(`${yes ? "ok    " : "FEHLT "}${name}${yes || more === undefined ? "" : ` ${JSON.stringify(more)}`}`); };

type Mod = Record<string, (req: Request) => Promise<Response>>;
const BASE = "http://localhost/api";
async function call(who: StoredUser, mod: Mod, method: "GET" | "POST" | "PATCH", path: string, body?: unknown) {
  const user: SessionUser = { id: who.id, email: who.email, name: who.name, role: who.role };
  const req = new Request(`${BASE}/${path}`, { method, headers: { "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const res = await actAs(user, () => mod[method](req));
  let d: any = {}; try { d = await res.json(); } catch { /* leer */ }
  return { s: res.status, d };
}
async function person(name: string, mail: string): Promise<StoredUser> {
  const u = { id: randomUUID(), name, email: mail, role: "lead", createdAt: new Date().toISOString() } as StoredUser;
  await saveUser(u);
  return u;
}
const fresh = async (u: StoredUser) => (await findUser(u.email)) as StoredUser;

async function main() {
  const materials = (await import("../src/app/api/materials/route")) as unknown as Mod;
  const chat = (await import("../src/app/api/chat/route")) as unknown as Mod;
  const notes = (await import("../src/app/api/notifications/route")) as unknown as Mod;

  // Firma mit Inhaberin, einem eingeladenen Admin, zwei Kräften, einem Auftraggeber und einer Fremden.
  let chef = await person("Karin Chefin", "chef@pruef.local");
  let firma: Company = await createCompany(chef, "Glanz Prüf GmbH");
  firma = await saveCompanyProfile(firma, { sites: [{ id: "s1", name: "Injoy" }, { id: "s2", name: "Praxis Dr. Sommer" }] } as Partial<Company> as never);
  let admin = await person("Anna Admin", "admin@pruef.local");
  let lena = await person("Lena Kraft", "lena@pruef.local");
  let omar = await person("Omar Kraft", "omar@pruef.local");
  let kunde = await person("Klaus Kunde", "kunde@pruef.local");
  const fremd = await person("Frida Fremd", "fremd@pruef.local");
  await createCompany(fremd, "Andere GmbH");
  for (const u of [admin, lena, omar, kunde]) await joinCompany(u, firma.inviteCode);
  admin = await fresh(admin); await saveUser({ ...admin, role: "lead", memberRole: "admin" }); admin = await fresh(admin);
  kunde = await fresh(kunde); await saveUser({ ...kunde, memberRole: "client" }); kunde = await fresh(kunde);
  lena = await fresh(lena); omar = await fresh(omar); chef = await fresh(chef);
  ok("Firma steht: Kraft ist keine Leitung, Admin ist Leitung", lena.role !== "lead" && admin.role === "lead" && admin.memberRole === "admin", { lena: lena.role, admin: admin.role });

  /* ── 1. Material ───────────────────────────────────────────── */
  console.log("\n— Material —");
  const meldung = await call(lena, materials, "POST", "materials", {
    orders: [{ siteName: "Injoy", items: [{ label: "Müllbeutel", qty: "2", note: "  die blauen, 60 l  " }, { label: "Handschuhe", qty: "1" }] }],
    note: "Bitte bis Freitag", category: "material", urgent: true,
  });
  const o: MaterialOrder | undefined = meldung.d.order;
  ok("Melden: 201 mit Bestellung", meldung.s === 201 && Boolean(o?.id), meldung);
  ok("Notiz hängt am Posten, gekürzt und sauber", o?.items[0].note === "die blauen, 60 l" && o?.items.length === 2, o?.items);
  ok("Notiz ist kein eigener Posten", !o?.items.some((i) => /blauen/i.test(i.label)), o?.items);
  ok("Posten ohne Notiz trägt kein leeres Feld", o !== undefined && !("note" in o.items[1]), o?.items[1]);
  ok("Ein Satz je Posten: „Müllbeutel × 2 (die blauen, 60 l)“", o !== undefined && itemLine(o.items[0]) === "Müllbeutel × 2 (die blauen, 60 l)", o && itemLine(o.items[0]));
  for (const lead of [chef, admin]) {
    const n = (await listNotifications(lead.email)).find((x) => x.kind === "material.request");
    ok(`Nachricht an die Leitung (${lead.name}) nennt die Notiz`, Boolean(n && n.body.includes("Müllbeutel × 2 (die blauen, 60 l)") && n.title.startsWith("Dringend:")), n);
    ok(`… und führt zu genau dieser Meldung (${lead.name})`, n?.ref?.type === "material" && n.ref.id === o?.id, n?.ref);
  }
  ok("Wer meldet, bekommt keine Nachricht über sich selbst", !(await listNotifications(lena.email)).some((x) => x.kind === "material.request"));
  const dringend = (await call(chef, notes, "GET", "notifications?box=inbox")).d.notifications?.find((x: any) => x.kind === "material.request");
  ok("Dringend gemeldet steht bei der Leitung als „dringend“", dringend?.level === "dringend", dringend?.level);

  ok("Kraft ohne Objekt: abgelehnt", (await call(lena, materials, "POST", "materials", { items: [{ label: "Seife", qty: "1" }] })).s === 400);
  ok("Leitung darf für alle Objekte melden", (await call(chef, materials, "POST", "materials", { items: [{ label: "Seife", qty: "3", note: "Nachfüllpack" }] })).s === 201);
  ok("Auftraggeber darf nichts melden", (await call(kunde, materials, "POST", "materials", { siteName: "Injoy", items: [{ label: "Seife", qty: "1" }] })).s === 403);
  ok("Ohne Posten: abgelehnt", (await call(lena, materials, "POST", "materials", { siteName: "Injoy", items: [{ label: "  ", qty: "1", note: "nur Notiz" }] })).s === 400);

  const sieht = async (u: StoredUser) => ((await call(u, materials, "GET", "materials")).d.orders || []) as MaterialOrder[];
  ok("Kraft sieht nur die eigene Meldung", (await sieht(lena)).length === 1 && (await sieht(omar)).length === 0);
  ok("Inhaberin und Admin sehen alle", (await sieht(chef)).length === 2 && (await sieht(admin)).length === 2);
  ok("Auftraggeber sieht keine", (await sieht(kunde)).length === 0);
  ok("Fremde Firma sieht keine", (await sieht(fremd)).length === 0);
  ok("Notiz kommt in der Liste mit", (await sieht(admin)).find((x) => x.id === o?.id)?.items[0].note === "die blauen, 60 l");

  const setze = (u: StoredUser, id: string, status: string) => call(u, materials, "PATCH", "materials", { id, action: "status", status });
  ok("Kraft darf keine Stufe setzen", (await setze(lena, o!.id, "bestellt")).s === 403);
  ok("Andere Kraft darf nicht zurückziehen", (await call(omar, materials, "PATCH", "materials", { id: o!.id, action: "cancel" })).s === 403);
  ok("Fremde Firma kommt nicht an die Meldung", (await setze(fremd, o!.id, "bestellt")).s === 404);
  ok("Unbekannte Stufe: abgelehnt", (await setze(chef, o!.id, "weg")).s === 400);
  const bestellt = await setze(admin, o!.id, "bestellt");
  ok("Admin setzt „bestellt“, Zeitpunkt und Person stehen dabei", bestellt.s === 200 && bestellt.d.order?.status === "bestellt" && Boolean(bestellt.d.order?.orderedAt) && bestellt.d.order?.orderedBy === admin.email, bestellt.d.order);
  ok("Bestellt lässt sich nicht mehr zurückziehen", (await call(lena, materials, "PATCH", "materials", { id: o!.id, action: "cancel" })).s === 400);
  const da = await setze(chef, o!.id, "erledigt");
  ok("Inhaberin setzt „ist da“, „bestellt“ bleibt stehen", da.d.order?.status === "erledigt" && Boolean(da.d.order?.doneAt) && da.d.order?.orderedBy === admin.email, da.d.order);
  const post = (await listNotifications(lena.email)).filter((x) => x.kind === "material.status");
  ok("Die Kraft bekommt je Stufe Bescheid, mit Notiz", post.length === 2 && post.some((x) => /Ist da/.test(x.title) && x.body.includes("(die blauen, 60 l)")) && post.some((x) => /Bestellt/.test(x.title)), post.map((x) => [x.title, x.body]));
  const zurueck = await setze(chef, o!.id, "offen");
  ok("Verklickt: zurück auf „gemeldet“ räumt die Zeitpunkte ab", zurueck.d.order?.status === "offen" && !zurueck.d.order?.orderedAt && !zurueck.d.order?.doneAt, zurueck.d.order);
  const direkt = await setze(chef, o!.id, "erledigt");
  ok("„Ist da“ ohne „bestellt“ zählt als beides", Boolean(direkt.d.order?.orderedAt) && Boolean(direkt.d.order?.doneAt), direkt.d.order);
  await setze(chef, o!.id, "offen");
  ok("Offene eigene Meldung zurückziehen", (await call(lena, materials, "PATCH", "materials", { id: o!.id, action: "cancel" })).s === 200 && (await sieht(lena)).length === 0);
  ok("Zurückgezogen ist weg: 404", (await setze(chef, o!.id, "bestellt")).s === 404);
  ok("Kennung mit Pfadzeichen: abgelehnt", (await setze(chef, "../../x", "bestellt")).s === 400);

  /* ── 2. Chat ───────────────────────────────────────────────── */
  console.log("\n— Chat —");
  for (const [text, want] of [
    ["Die Schicht morgen ist auf 9 Uhr verschoben", true], ["Der Einsatz am Freitag fällt aus", true], ["Morgen bitte schon um 6 statt um 7 anfangen", true],
    ["Dein Termin am 12.01. wurde geändert", true], ["Kannst du morgen eine Stunde früher anfangen?", true], ["The shift tomorrow is cancelled", true],
    ["Bis morgen!", false], ["Bin um 8 Uhr da", false], ["Danke für deine Arbeit!", false], ["Ich brauche Material", false], ["Das Treffen war schön, danke", false], ["", false],
  ] as [string, boolean][]) ok(`Marke „Termin“: ${want ? "ja" : "nein"} bei „${text}“`, planChangeIn(text) === want);
  ok("markOf liefert „termin“ oder nichts", markOf("Schicht morgen verschoben auf 10 Uhr") === "termin" && markOf("Hallo") === undefined);

  const schreib = (u: StoredUser, to: string, body: string) => call(u, chat, "POST", "chat", { toEmail: to, body });
  const m1 = (await schreib(lena, chef.email, "Hallo Karin, ich bin gleich da")).d.message as ChatMessage;
  ok("Nachricht gesendet, ohne Marke", Boolean(m1?.id) && !m1.mark, m1);
  const m2 = (await schreib(chef, lena.email, "Die Schicht morgen ist auf 9 Uhr verschoben")).d.message as ChatMessage;
  ok("Nachricht über geänderten Einsatz trägt die Marke", m2?.mark === "termin", m2);

  const aendern = (u: StoredUser, withWhom: string, id: string, body: string) => call(u, chat, "PATCH", "chat", { action: "edit", with: withWhom, id, body });
  const ziehen = (u: StoredUser, withWhom: string, id: string) => call(u, chat, "PATCH", "chat", { action: "retract", with: withWhom, id });
  const e1 = await aendern(lena, chef.email, m1.id, "Hallo Karin, ich bin in 10 Minuten da");
  ok("Eigene Nachricht ändern: neuer Text und „bearbeitet“", e1.s === 200 && e1.d.message?.body === "Hallo Karin, ich bin in 10 Minuten da" && Boolean(e1.d.message?.editedAt), e1);
  ok("Fremde Nachricht ändern: 403", (await aendern(chef, lena.email, m1.id, "gefälscht")).s === 403);
  ok("Dritte Person kommt nicht an das Gespräch", [403, 404].includes((await aendern(omar, chef.email, m1.id, "gefälscht")).s));
  ok("Leer ändern: abgelehnt", (await aendern(lena, chef.email, m1.id, "   ")).s === 400);
  const gespeichert = await getJson<ChatMessage>(chatPath(firma.id, convoKey(lena.email, chef.email), m1.id));
  ok("Gespeichert ist nur der neue Text", gespeichert?.body === "Hallo Karin, ich bin in 10 Minuten da");
  const hinweis = (await listNotifications(chef.email)).find((n) => n.ref?.type === "chat" && n.ref.id === m1.id);
  ok("Der Hinweis bei der Empfängerin zeigt den neuen Text", hinweis?.body === "Hallo Karin, ich bin in 10 Minuten da", hinweis?.body);
  const e2 = await aendern(chef, lena.email, m2.id, "Alles bleibt wie geplant, danke!");
  ok("Nach dem Ändern fällt die Marke weg, wenn sie nicht mehr passt", e2.d.message && !e2.d.message.mark, e2.d.message);
  const e3 = await aendern(chef, lena.email, m2.id, "Der Einsatz morgen fällt aus");
  ok("… und kommt wieder, wenn sie passt", e3.d.message?.mark === "termin", e3.d.message);
  // Älter als 15 Minuten: nicht mehr änderbar, aber noch zurückziehbar.
  const alt = convoKey(lena.email, chef.email);
  await putJson(chatPath(firma.id, alt, m1.id), { ...(gespeichert as ChatMessage), createdAt: new Date(Date.now() - 20 * 60_000).toISOString() });
  const spaet = await aendern(lena, chef.email, m1.id, "zu spät");
  ok("Nach 15 Minuten: Ändern abgelehnt (409, too-late)", spaet.s === 409 && spaet.d.reason === "too-late", spaet);
  ok("Fremde Nachricht zurückziehen: 403", (await ziehen(chef, lena.email, m1.id)).s === 403);
  const z1 = await ziehen(lena, chef.email, m1.id);
  ok("Eigene Nachricht zurückziehen: Text weg, Marke „zurückgezogen“", z1.s === 200 && z1.d.message?.body === "" && Boolean(z1.d.message?.retractedAt), z1);
  ok("Zweimal zurückziehen: 409", (await ziehen(lena, chef.email, m1.id)).s === 409);
  ok("Zurückgezogenes lässt sich nicht ändern", (await aendern(lena, chef.email, m1.id, "doch")).s === 409);
  const verlauf = (await call(chef, chat, "GET", `chat?with=${encodeURIComponent(lena.email)}`)).d.messages as ChatMessage[];
  ok("Im Verlauf der anderen steht kein alter Text mehr", verlauf.find((m) => m.id === m1.id)?.body === "" && Boolean(verlauf.find((m) => m.id === m1.id)?.retractedAt));
  ok("Der Hinweis zeigt „Nachricht zurückgezogen“", (await listNotifications(chef.email)).find((n) => n.ref?.type === "chat" && n.ref.id === m1.id)?.body === "Nachricht zurückgezogen");
  const liste = (await call(chef, chat, "GET", "chat")).d.conversations as { person: { email: string }; lastMessage?: { body: string } }[];
  ok("Vorschau in der Liste nennt nie den alten Text", !JSON.stringify(liste).includes("10 Minuten"));
  await putJson(chatPath(firma.id, alt, m2.id), { ...(await getJson<ChatMessage>(chatPath(firma.id, alt, m2.id)))!, createdAt: new Date(Date.now() - 25 * 3_600_000).toISOString() });
  ok("Nach einem Tag: Zurückziehen abgelehnt (409)", (await ziehen(chef, lena.email, m2.id)).s === 409);

  // Gruppe: ändern und zurückziehen gehen auch dort; benennen darf nur die Leitung.
  const g1 = (await schreib(omar, "room:team", "Guten Morgen zusammen")).d.message as ChatMessage;
  ok("Gruppen-Nachricht gesendet", Boolean(g1?.id), g1);
  ok("In der Gruppe: eigene ändern", (await aendern(omar, "room:team", g1.id, "Guten Morgen, alle!")).d.message?.body === "Guten Morgen, alle!");
  ok("In der Gruppe: fremde ändern 403", (await aendern(lena, "room:team", g1.id, "x")).s === 403);
  ok("Auch die Leitung ändert keine fremde Nachricht", (await aendern(chef, "room:team", g1.id, "x")).s === 403 && (await ziehen(chef, "room:team", g1.id)).s === 403);
  ok("In der Gruppe: eigene zurückziehen", (await ziehen(omar, "room:team", g1.id)).s === 200);
  const nenne = (u: StoredUser, name: string) => call(u, chat, "PATCH", "chat", { action: "name", with: "room:team", name });
  ok("Gruppe benennen: Kraft 403", (await nenne(lena, "Die Besten")).s === 403);
  ok("Gruppe benennen: Auftraggeber kommt nicht durch", [403, 404].includes((await nenne(kunde, "Kunden")).s));
  const n1 = await nenne(chef, "Team Nord");
  ok("Gruppe benennen: Inhaberin darf", n1.s === 200 && n1.d.name === "Team Nord", n1);
  const n2 = await nenne(admin, "Team Süd");
  ok("Gruppe benennen: eingeladener Admin darf", n2.s === 200 && n2.d.name === "Team Süd", n2);
  ok("Die Gruppe heißt für alle so", ((await call(lena, chat, "GET", "chat")).d.conversations as { person: { email: string; name: string } }[]).find((c) => c.person.email === "room:team")?.person.name === "Team Süd");

  /* ── 3. Nachrichten löschen ────────────────────────────────── */
  console.log("\n— Nachrichten —");
  for (let i = 0; i < 4; i += 1) await notifyUser({ userEmail: omar.email, companyId: firma.id, kind: "task.new", title: `Aufgabe ${i + 1}`, body: "Bitte heute erledigen.", from: chef.email });
  const eingang = async (box = "inbox") => (await call(omar, notes, "GET", `notifications?box=${box}`)).d as { notifications: { id: string }[]; unread: number };
  const vorher = await eingang();
  ok("Eingang gefüllt", vorher.notifications.length >= 4, vorher.notifications.length);
  const eine = vorher.notifications[0].id;
  const weg = await call(omar, notes, "PATCH", "notifications", { action: "delete", id: eine });
  ok("Eine löschen: aus dem Eingang, im Papierkorb", weg.s === 200 && !(await eingang()).notifications.some((n) => n.id === eine) && (await eingang("trash")).notifications.some((n) => n.id === eine));
  ok("Fremde Nachricht löschen: 404", (await call(lena, notes, "PATCH", "notifications", { action: "delete", id: eine })).s === 404);
  ok("Zurückholen: wieder im Eingang", (await call(omar, notes, "PATCH", "notifications", { action: "restore", id: eine })).s === 200 && (await eingang()).notifications.some((n) => n.id === eine));
  const alle = await call(omar, notes, "PATCH", "notifications", { action: "deleteAll" });
  ok("Alle löschen: Eingang leer, nichts mehr ungelesen", alle.s === 200 && alle.d.unread === 0 && (await eingang()).notifications.length === 0, alle.d);
  ok("Alles liegt im Papierkorb", (await eingang("trash")).notifications.length === vorher.notifications.length);
  ok("Der Eingang der anderen bleibt unberührt", (await listNotifications(chef.email, { box: "inbox" })).length > 0);
  const zur = await call(omar, notes, "PATCH", "notifications", { action: "restoreAll" });
  ok("Alles zurückholen", zur.s === 200 && (await eingang()).notifications.length === vorher.notifications.length && (await eingang("trash")).notifications.length === 0);
  // Ein Konto, das es nicht (mehr) gibt, ist nicht angemeldet.
  const niemand = { id: "x", name: "Niemand", email: "niemand@pruef.local", role: "solo" } as StoredUser;
  ok("Ohne gültige Anmeldung: 401", (await call(niemand, notes, "PATCH", "notifications", { action: "deleteAll" })).s === 401);

  console.log(`\n${good} richtig, ${bad} falsch`);
  process.exit(bad ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
