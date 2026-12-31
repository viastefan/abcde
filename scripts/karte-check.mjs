#!/usr/bin/env node
/**
 * Team, Einladen, Profil, Karte, Archiv und Nachweise gegen einen lokalen Server (Muster: konnektor-anmelden-check.mjs).
 *   BASE=http://localhost:3113 node scripts/karte-check.mjs
 * Prüft jeden Weg, den die iPhone-Seiten Team, Profil, Karte und Einladen aufrufen: Rechte, Felder, Fehlertexte.
 */
const BASE = (process.env.BASE || "http://localhost:3113").replace(/\/$/, "");
let bad = 0, n = 0;
const step = (name, ok, extra = "") => { n += 1; console.log(`${ok ? "ok    " : "FEHLT "}${name}${extra !== "" ? ` (${String(extra).slice(0, 220)})` : ""}`); if (!ok) bad += 1; };
const json = (r) => r.json().catch(() => ({}));
const jar = new Map();
async function call(who, method, path, body) {
  const r = await fetch(BASE + path, { method, redirect: "manual", headers: { "Content-Type": "application/json", ...(who ? { Cookie: jar.get(who) || "" } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const set = (r.headers.get("set-cookie") || "").split(";")[0];
  if (who && set.includes("=") && !set.endsWith("=")) jar.set(who, set);
  const type = r.headers.get("content-type") || "";
  return { status: r.status, type, data: type.includes("json") ? await json(r) : Buffer.from(await r.arrayBuffer()) };
}
const get = (w, p) => call(w, "GET", p), post = (w, p, b) => call(w, "POST", p, b), patch = (w, p, b) => call(w, "PATCH", p, b);
const stamp = Date.now().toString(36);
const mail = (w) => `${w}-06-${stamp}@test.local`;
async function person(who, name, email = mail(who)) {
  const { data } = await post(null, "/api/auth/code/request", { email });
  await post(who, "/api/auth/register", { name, email, code: data.devCode });
  return email;
}
async function login(who, email) {
  const { data } = await post(null, "/api/auth/code/request", { email });
  return post(who, "/api/auth/code/verify", { email, code: data.devCode });
}
const JPG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=";
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

// ── Firma, Leitung, zweite Leitung, Kraft, Auftraggeber, fremde Firma
const chef = await person("chef", "Stefan Chef"), lena = await person("lena", "Lena Kraft"), fremd = await person("fremd", "Fremde Chefin");
const firma = await post("chef", "/api/company", { action: "create", name: "Glanz GmbH" });
await post("fremd", "/api/company", { action: "create", name: "Andere GmbH" });
await post("lena", "/api/company", { action: "join", code: firma.data.company?.inviteCode });
await post("chef", "/api/sites", { name: "Praxis Dr. Sommer", address: "Marienplatz 1, 80331 München", spot: { lat: 48.1374, lng: 11.5755, street: "Marienplatz 1", zip: "80331", city: "München" } });
step("Firma mit Leitung und Kraft", Boolean(firma.data.company?.id));

// ── Einladen
let r = await post("chef", "/api/admin/members", { name: "Mia Neu", email: mail("mia"), site: "Praxis Dr. Sommer" });
step("Mitarbeiter einladen (Name und E-Mail)", r.status === 201 && "mailSent" in r.data, r.status);
r = await post("chef", "/api/admin/members", { name: "Mia Neu", email: mail("mia") });
step("dieselbe noch einmal: 409 mit Satz", r.status === 409 && r.data.error, r.data.error);
r = await post("lena", "/api/admin/members", { name: "X", email: mail("x") });
step("Kraft darf nicht einladen", r.status === 403, r.data.error);
r = await post("chef", "/api/company", { action: "invite", email: mail("ada"), role: "admin", site: "" });
const adaToken = r.data.token;
step("Admin einladen", r.status === 200 && Boolean(adaToken), r.data.mailSent);
r = await post("chef", "/api/company", { action: "invite", email: mail("kunde"), role: "client", site: "Praxis Dr. Sommer" });
const kundeToken = r.data.token;
step("Kunde einladen am Objekt", r.status === 200 && Boolean(kundeToken));
r = await post("chef", "/api/company", { action: "invite.link", role: "worker", site: "" });
step("Link teilen ohne E-Mail", r.status === 201 && /^\/einladung\//.test(r.data.path || ""));
r = await get("chef", "/api/admin/invitations");
step("Liste offener Einladungen", r.status === 200 && r.data.invitations.length === 3 && !r.data.invitations.some((i) => i.email === lena), r.data.invitations?.map((i) => `${i.role}/${i.via}/${i.site || "-"}`).join(" "));
step("Einladung der Kraft kennt das Objekt", r.data.invitations?.find((i) => i.email === mail("mia"))?.site === "Praxis Dr. Sommer");
r = await get("chef", `/api/admin/invitations?email=${encodeURIComponent(mail("mia"))}`);
step("Einzelheiten mit Verlauf", r.status === 200 && r.data.invitation.steps.length === 1);
r = await patch("chef", "/api/admin/members", { action: "resetAccess", email: mail("mia") });
step("Erneut senden (Konto)", r.status === 200 && "mailSent" in r.data);
r = await post("chef", "/api/company", { action: "invite.resend", token: adaToken });
step("Erneut senden (Link)", r.status === 200 && "mailSent" in r.data);

// Annehmen
const ada = await person("ada", "Ada Zwei", mail("ada"));
r = await post("ada", `/api/invite/${adaToken}`, {});
step("Admin nimmt an", r.status < 300, `${r.status} ${JSON.stringify(r.data)}`);
const kunde = await person("kunde", "Karl Kunde", mail("kunde"));
r = await post("kunde", `/api/invite/${kundeToken}`, {});
step("Kunde nimmt an", r.status < 300, r.status);

// ── Team lesen, je Sicht
r = await get("chef", "/api/company");
const rows = r.data.members || [];
step("Leitung sieht Team, nur Mia ist ausstehend", rows.length === 5 && rows.filter((m) => m.accessState === "ausstehend").map((m) => m.email).join() === mail("mia"), rows.map((m) => `${m.name}:${m.memberRole}:${m.accessState || "-"}`).join(" "));
r = await get("ada", "/api/company");
step("Zweite Leitung sieht, wer noch nicht angemeldet war", (r.data.members || []).find((m) => m.email === mail("mia"))?.accessState === "ausstehend", r.data.isOwner);
r = await get("lena", "/api/company");
step("Kraft sieht Team ohne Code und ohne Zugangs-Stand", r.data.company.inviteCode === "" && r.data.members.every((m) => !m.accessState), r.data.members.length);
step("Kraft sieht, wer leitet (für „An deine Leitung“)", r.data.members.filter((m) => m.memberRole === "admin").length === 2);
r = await get("kunde", "/api/company");
step("Kunde sieht nur Inhaber und sich", r.data.members.length === 2 && !r.data.members.some((m) => m.email === lena));

// ── Profil
r = await get("lena", "/api/profile");
step("Profil lesen", r.status === 200 && r.data.me.email === lena && r.data.me.avatarUrl, r.data.me?.avatarUrl?.slice(0, 40));
for (const [k, v] of [["phone", "+49 170 1234567"], ["street", "Weg 1"], ["zip", "80331"], ["city", "München"], ["emergencyName", "Oma"], ["emergencyPhone", "089 123456"], ["about", "Ich mag es sauber."]]) {
  r = await patch("lena", "/api/profile", { [k]: v });
  if (r.status !== 200 || r.data.me[k] !== v) step(`Feld ${k} speichern`, false, JSON.stringify(r.data));
}
step("Alle Felder einzeln gespeichert", true);
r = await patch("lena", "/api/profile", { phone: "abc" });
step("Falsche Nummer: 400 mit Satz", r.status === 400 && r.data.error, r.data.error);
r = await patch("lena", "/api/profile", { zip: "?" });
step("Falsche PLZ: 400 mit Satz", r.status === 400 && r.data.error, r.data.error);
r = await patch("lena", "/api/profile", { phone: "" });
step("Feld leeren", r.status === 200 && r.data.me.phone === "");
await patch("lena", "/api/profile", { phone: "+49 170 1234567" });
r = await patch("lena", "/api/profile", { weeklyHours: 10 });
step("Kraft ändert eigene Stunden nicht", r.data.me?.weeklyHours === null, r.data.me?.weeklyHours);
r = await patch("chef", "/api/profile", { weeklyHours: 38.5, startDate: "2024-02-01" });
step("Leitung trägt eigene Stunden ein", r.data.me?.weeklyHours === 38.5 && r.data.me?.startDate === "2024-02-01");
r = await patch("lena", "/api/profile", { name: "" });
step("Leerer Name: 400", r.status === 400, r.data.error);

// ── Bild
r = await patch("lena", "/api/profile", { avatarMake: { hair: "bob", background: "e1e9fe" } });
let url = r.data.me?.avatarUrl;
step("Gestalteter Avatar gespeichert", r.status === 200 && Boolean(url), url);
let img = await get("lena", url);
step("Bild lässt sich laden", img.status === 200 && img.type.startsWith("image/"), `${img.status} ${img.type}`);
img = await get("chef", url);
step("Leitung sieht das neue Bild", img.status === 200);
img = await get(null, url);
step("ohne Anmeldung nicht", img.status === 401, img.status);
r = await patch("lena", "/api/profile", { avatar: PNG });
step("Figur oder Foto als Bild, neue Adresse", r.status === 200 && r.data.me.avatarUrl !== url);
url = r.data.me.avatarUrl;
r = await get("chef", "/api/company");
step("Neues Bild steht im Team", r.data.members.find((m) => m.email === lena)?.avatarUrl === url);
r = await patch("lena", "/api/profile", { avatar: "data:image/gif;base64,R0lGOD" });
step("Falsches Bild: 400 mit Satz", r.status === 400, r.data.error);
r = await patch("lena", "/api/profile", { avatar: null });
step("Bild entfernen", r.status === 200 && !r.data.me.avatarUrl);

// ── Karte
r = await get("lena", "/api/profile/card");
step("Eigene Karte", r.status === 200 && r.data.card.self && r.data.card.about === "Ich mag es sauber.");
r = await get("chef", `/api/profile/card?email=${encodeURIComponent(lena)}`);
step("Leitung sieht Karte mit Telefon", r.data.card?.phone === "+49 170 1234567");
r = await get("lena", `/api/profile/card?email=${encodeURIComponent(chef)}`);
step("Kraft sieht Karte der Leitung", r.data.card?.role === "owner");
r = await get("fremd", `/api/profile/card?email=${encodeURIComponent(lena)}`);
step("Fremde Firma: 404", r.status === 404);
r = await get("kunde", `/api/profile/card?email=${encodeURIComponent(lena)}`);
step("Kunde sieht keine Kraft", r.status === 404);
r = await get("kunde", `/api/profile/card?email=${encodeURIComponent(chef)}`);
step("Kunde sieht den Inhaber", r.status === 200 && r.data.card.role === "owner");

// ── Archiv
r = await get("lena", "/api/archiv");
const nr = r.data.number;
step("Kontonummer, aus", /^\d{3} \d{3} \d{3}$/.test(nr) && r.data.on === false && !r.data.code, nr);
r = await post("lena", "/api/archiv", { action: "on" });
const code = r.data.code;
step("Einschalten", r.data.on && /^.{4}-.{4}-.{4}-.{4}$/.test(code) && r.data.url.includes("/archiv#"));
r = await post(null, "/api/archiv/offen", { number: nr, code });
step("Öffnen mit Nummer und Code", r.status === 200 && Array.isArray(r.data.months), r.data.name);
r = await post("lena", "/api/archiv", { action: "new" });
step("Neuer Code", r.data.code !== code);
r = await post(null, "/api/archiv/offen", { number: nr, code });
step("Alter Code gilt nicht mehr", r.status === 403, r.data.error);
r = await post("lena", "/api/archiv", { action: "off" });
step("Ausschalten", r.data.on === false && !r.data.code);

// ── Nachweise
r = await get("lena", "/api/archiv/nachweise");
step("Eigene Nachweise lesen", r.status === 200 && r.data.darfHochladen === true, r.data.nachweise?.length);
r = await post("lena", "/api/archiv/nachweise", { action: "upload", art: "papiervertrag", titel: "Arbeitsvertrag Foto", seiten: [PNG, PNG] });
const own = r.data.id;
step("Zwei Fotos hochladen", r.status === 200 && /^u\./.test(own || ""), r.data.error || "");
r = await get("lena", "/api/archiv/nachweise");
const mineRow = r.data.nachweise?.find((x) => x.id === own);
step("steht an der eigenen Karte", Boolean(mineRow), JSON.stringify(mineRow));
step("eigener Nachweis ist als eigener erkennbar", mineRow?.meins === true);
let pdf = await get("lena", `/api/archiv/nachweise?id=${own}`);
step("öffnet sich als PDF", pdf.status === 200 && pdf.type.includes("pdf") && pdf.data.subarray(0, 5).toString() === "%PDF-");
r = await get("chef", `/api/archiv/nachweise?person=${encodeURIComponent(lena)}`);
const chefRow = r.data.nachweise?.find((x) => x.id === own);
step("Leitung sieht ihn an der Karte", Boolean(chefRow) && !chefRow.meins, r.data.darfHochladen);
r = await post("chef", "/api/archiv/nachweise", { action: "upload", person: lena, art: "belehrung", titel: "Belehrung Reinigungsmittel", seiten: [PNG] });
const byChef = r.data.id;
step("Leitung legt für die Person ab", r.status === 200, r.data.error || "");
r = await post("lena", "/api/archiv/nachweise", { action: "loeschen", id: byChef });
step("Person löscht nichts von der Leitung", r.status === 404);
r = await post("lena", "/api/archiv/nachweise", { action: "loeschen", id: own });
step("Eigenen zurücknehmen", r.status === 200);
r = await get("ada", `/api/archiv/nachweise?person=${encodeURIComponent(lena)}`);
step("Zweite Leitung sieht Nachweise", r.status === 200 && r.data.nachweise.some((x) => x.id === byChef));
for (const who of ["fremd", "kunde"]) { r = await get(who, `/api/archiv/nachweise?person=${encodeURIComponent(lena)}`); step(`${who} sieht nichts`, r.status === 404); }
r = await get("lena", `/api/archiv/nachweise?person=${encodeURIComponent(chef)}`);
step("Kraft sieht nichts von der Leitung", r.status === 404);
r = await post("lena", "/api/archiv/nachweise", { action: "upload", art: "unterlage", titel: "", seiten: [PNG] });
step("Ohne Namen: 400 mit Satz", r.status === 400, r.data.error);
r = await post("lena", "/api/archiv/nachweise", { action: "upload", art: "unterlage", titel: "Kaputt", seiten: [JPG] });
step("Kaputtes Foto: 400 mit Satz", r.status === 400, r.data.error);
// Dokument aus der App (Papier fotografieren, api/documents) liegt an derselben Karte.
r = await post("lena", "/api/documents", { upload: crypto.randomUUID(), index: 0, total: 1, fileName: "Zeugnis.pdf", type: "application/pdf", data: Buffer.from("%PDF-1.4\n%%EOF\n").toString("base64"), title: "Zeugnis", visibility: "lead", personal: true });
step("Persönliches Dokument ablegen", r.status < 300, JSON.stringify(r.data));
r = await get("lena", "/api/archiv/nachweise");
step("erscheint an der Karte", r.data.nachweise.some((x) => x.titel === "Zeugnis"), r.data.nachweise.map((x) => x.titel).join(", "));
// Verlangte Unterlagen
const zoe = await person("zoe", "Zoe Zusatz");
r = await post("chef", "/api/company", { action: "invite", email: zoe, role: "worker" });
await call("chef", "PUT", `/api/invite/${r.data.token}/anstellung`, { art: "minijob", unterlagen: ["Gesundheitszeugnis"] }).then(async (x) => { if (x.status >= 300) { const y = await post("chef", `/api/invite/${r.data.token}/anstellung`, { art: "minijob", unterlagen: ["Gesundheitszeugnis"] }); step("Unterlagen verlangen", y.status < 300, JSON.stringify(y.data)); } else step("Unterlagen verlangen", true); });
await post("zoe", `/api/invite/${r.data.token}`, {});
r = await get("zoe", "/api/archiv/nachweise");
step("Verlangt steht an der Karte", r.data.verlangt?.[0]?.name === "Gesundheitszeugnis" && r.data.verlangt[0].da === false, JSON.stringify(r.data.verlangt));
r = await post("zoe", "/api/archiv/nachweise", { action: "upload", art: "unterlage", titel: "Gesundheitszeugnis", fuer: "Gesundheitszeugnis", seiten: [PNG] });
r = await get("zoe", "/api/archiv/nachweise");
step("Nach dem Foto ist sie da", r.data.verlangt?.[0]?.da === true);

// ── Archiv mit Code per E-Mail (LOG = Protokoll des Prüf-Servers, dort steht der Code)
if (process.env.LOG) {
  const { readFileSync } = await import("node:fs");
  const nummer = (await get("zoe", "/api/archiv")).data.number;
  r = await post(null, "/api/archiv/offen", { action: "code", number: nummer });
  step("Archiv: Code anfordern", r.status === 200);
  let hit = null;
  for (let i = 0; i < 20 && !hit; i++) { await new Promise((ok) => setTimeout(ok, 500)); hit = [...readFileSync(process.env.LOG, "utf8").matchAll(new RegExp(`\\[archiv\\] Prüfstand-Code für ${zoe}: (\\d{6})`, "g"))].pop(); }
  step("Archiv: Code kommt an", Boolean(hit));
  r = await post(null, "/api/archiv/offen", { action: "pruefen", number: nummer, code: "000000" });
  step("Archiv: falscher Code abgelehnt", r.status === 403, r.data.error);
  r = await post(null, "/api/archiv/offen", { action: "pruefen", number: nummer, code: hit?.[1] });
  const ticket = r.data.ticket;
  step("Archiv: richtiger Code öffnet", r.status === 200 && Boolean(ticket));
  r = await post(null, "/api/archiv/offen", { ticket });
  const n1 = r.data.nachweise?.find((x) => x.titel === "Gesundheitszeugnis");
  step("Archiv zeigt den fotografierten Nachweis", Boolean(n1), r.data.nachweise?.map((x) => x.titel).join(", "));
  r = await post(null, "/api/archiv/offen", { ticket, nachweis: n1?.id });
  step("Archiv: Nachweis lädt als PDF", r.status === 200 && r.type.includes("pdf"));
  r = await post(null, "/api/archiv/offen", { action: "pruefen", number: nummer, code: hit?.[1] });
  step("Archiv: Code gilt nur einmal", r.status === 403);
}

// ── An deine Leitung (E12)
r = await post("lena", "/api/agreements", { title: "Mein Wunsch", text: "Ich möchte künftig zwanzig Stunden arbeiten.", to: ada });
step("Kraft wählt die Leitung", r.status === 201 && r.data.agreement.company.email === ada, r.data.agreement?.company?.email);
r = await post("lena", "/api/agreements", { title: "Mein Wunsch", text: "Ich möchte künftig zwanzig Stunden arbeiten." });
step("Ohne Wahl geht es an den Inhaber", r.status === 201 && r.data.agreement.company.email === chef);
r = await post("lena", "/api/agreements", { title: "Mein Wunsch", text: "Ich möchte künftig zwanzig Stunden arbeiten.", to: zoe });
step("An eine Kollegin geht es nicht", r.status === 400, r.data.error);

// ── Zweiter Arbeitgeber (Profil, „Arbeitgeber")
const andere = (await get("fremd", "/api/company")).data.company.inviteCode;
r = await post("zoe", "/api/company", { action: "join", code: "FALSCH1" });
step("Falscher Firmen-Code: Satz statt Stille", r.status === 404 && r.data.error, r.data.error);
r = await post("zoe", "/api/company", { action: "join", code: andere });
step("Zweiter Firma beitreten", r.status === 200, r.data.error || "");
r = await get("zoe", "/api/employers");
step("Beide Firmen stehen im Profil", r.data.employers?.length === 2, r.data.employers?.map((e) => `${e.name}:${e.role}:${e.active}`).join(" "));
const erste = r.data.employers?.find((e) => !e.active);
r = await post("zoe", "/api/employers", { id: erste?.id });
step("Wechseln", r.status === 200 && r.data.employers.find((e) => e.active)?.id === erste?.id);

// ── Zugang beenden
r = await post("chef", "/api/company", { action: "member.impact", email: lena });
step("Vorschau vor dem Ende", r.status === 200 && r.data.impact.entries === 0, JSON.stringify(r.data));
r = await post("ada", "/api/company", { action: "member.remove", email: chef });
step("Inhaber kann niemand entfernen", r.status === 403, r.data.error);
r = await post("lena", "/api/company", { action: "member.remove", email: ada });
step("Kraft entfernt niemanden", r.status === 403);
r = await post("chef", "/api/company", { action: "invite.revoke", token: kundeToken });
step("Einladung zurückziehen", r.status === 200);
r = await post("chef", "/api/company", { action: "member.remove", email: lena, plan: { mode: "cancel" } });
step("Zugang beenden", r.status === 200, JSON.stringify(r.data));
r = await get("lena", "/api/profile/card");
step("Sitzung der Entfernten ist zu Ende", r.status === 401 || r.status === 404, r.status);
r = await get("chef", `/api/archiv/nachweise?person=${encodeURIComponent(lena)}`);
step("Nachweise bleiben bei der Firma lesbar", r.status === 200 && r.data.darfHochladen === false && r.data.nachweise.length > 0, r.data.nachweise?.length);
await login("lena", lena);
r = await get("lena", "/api/archiv/nachweise");
step("Die Person behält ihre Nachweise", r.status === 200 && r.data.nachweise.length > 0, r.data.nachweise?.length);

console.log(`\n${n - bad} von ${n} in Ordnung`);
process.exit(bad ? 1 : 0);
