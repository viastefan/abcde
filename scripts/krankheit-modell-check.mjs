/**
 * Alle Wege zu einem Sprachmodell und zum Konnektor, mit Krankheit und Unfall im Text und in den Daten. Aufruf nur über
 * scripts/krankheit-modell-check.sh: der startet einen eigenen Server, dessen Modell eine Attrappe ist und alles mitschreibt.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.BASE, DATA = process.env.DATA, LOG = process.env.MODELL_LOG;
if (!LOG) { console.error("Bitte über scripts/krankheit-modell-check.sh aufrufen."); process.exit(1); }
let bad = 0, n = 0;
const step = (what, ok, extra = "") => { n += 1; if (!ok) bad += 1; console.log(`${ok ? "ok    " : "FEHLT "}${what}${extra ? ` (${String(extra).slice(0, 220)})` : ""}`); };
const json = (r) => r.json().catch(() => ({}));
const call = async (cookie, method, path, body, lang = "de") => {
  const r = await fetch(BASE + path, { method, headers: { "Content-Type": "application/json", Cookie: cookie, "Accept-Language": lang }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, data: await json(r), cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
};
const post = (cookie, path, body, lang) => call(cookie, "POST", path, body, lang);
const sent = () => readFileSync(LOG, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((l) => l.model);
const clear = () => writeFileSync(LOG, "");
/** Nur was die Personen und Daten beitragen: die feste Anweisung (system) und die Beschreibung der Werkzeuge nennen das Wort natürlich. */
const payload = () => sent().map((l) => { const b = JSON.parse(l.body); return JSON.stringify(b.messages ?? b.text) + JSON.stringify((Array.isArray(b.system) ? b.system.slice(1) : [])); }).join("\n");
const SICK = /krank(?!enhaus)|fieber|unfall|verletz|gestürzt|knöchel|\bsick\b|fever|accident|chora|gorącz|wypadek|болеет|заболел|травм|مريض|حادث|sëmur|aksident|sickDays|incident/i;

const stamp = Date.now().toString(36), mail = (w) => `${w}-19-${stamp}@test.local`;
async function person(name, email) {
  const { data } = await post("", "/api/auth/code/request", { email });
  return (await post("", "/api/auth/register", { name, email, code: data.devCode })).cookie;
}
const chef = await person("Stefan Chef", mail("chef")), lena = await person("Lena Kraft", mail("lena")), ben = await person("Ben Maier", mail("ben")), kunde = await person("Karla Kunde", mail("kunde"));
const firma = (await post(chef, "/api/company", { action: "create", name: "Glanz GmbH" })).data.company;
for (const c of [lena, ben, kunde]) await post(c, "/api/company", { action: "join", code: firma.inviteCode });
await post(chef, "/api/company", { action: "member.role", email: mail("kunde"), memberRole: "client" });
const file = join(DATA, "tmax", "companies", `${firma.id}.json`), rec = JSON.parse(readFileSync(file, "utf8"));
writeFileSync(file, JSON.stringify({ ...rec, tarif: "ultra" }));
for (const [name, address] of [["Praxis Dr. Sommer", "Hauptstraße 5, 84028 Landshut"], ["Krankenhaus Achdorf", "Achdorfer Weg 3, 84036 Landshut"]]) await post(chef, "/api/sites", { name, address });
for (const c of [chef, lena, ben, kunde]) await post(c, "/api/privacy", { action: "aiConsent", yes: true });
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
const plus = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(Date.now() + d * 86_400_000));
step("Firma mit Leitung, zwei Kräften, Auftraggeber", Boolean(firma?.id));

// Daten, die niemand draußen sehen darf: Krankmeldung, Unfall, eine Absage mit Grund
step("Lena meldet sich krank", (await post(lena, "/api/absences", { kind: "krank", from: today, to: plus(2), note: "Fieber seit gestern" })).status < 300);
step("Ben meldet einen Unfall", (await post(ben, "/api/incidents", { kind: "unfall", description: "Auf der Treppe gestürzt", injury: "Knöchel verletzt", care: "arzt", severity: "mittel", siteName: "Praxis Dr. Sommer" })).status < 300);
await post(ben, "/api/absences", { kind: "sonstiges", from: plus(5), to: plus(5), note: "Arzttermin mit dem Kind" });
const token = (await post(chef, "/api/connectors", { action: "token.create", label: "Prüfung" })).data.token;
const mcp = async (name, args = {}) => { const r = await fetch(`${BASE}/api/mcp`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) }); return (await json(r)).result?.content?.[0]?.text || ""; };
const shift = JSON.parse(await mcp("stundello_schedule_create", { forEmail: mail("lena"), date: plus(1), startTime: "08:00", endTime: "12:00", title: "Praxis Dr. Sommer", label: "Praxis Dr. Sommer" }) || "{}");
step("Einsatz für Lena morgen", Boolean(shift.entry?.id || shift.id), JSON.stringify(shift).slice(0, 120));

// 1. Gegenprobe: eine normale Frage erreicht das Modell, und nichts in den gelesenen Daten verrät etwas
clear();
const normal = await post(chef, "/api/ai/ask", { text: "Gib mir bitte einen Überblick über alles Neue in der Firma und im Team" });
step("normale Frage geht an das Modell", normal.data.mode === "ki" && sent().length === 2, `${normal.status} ${normal.data.mode} ${sent().length}`);
step("gelesene Daten ohne Krankheit und Unfall", !SICK.test(payload()) && /Lena Kraft/.test(payload()), payload().match(new RegExp(`.{40}(?:${SICK.source}).{40}`, "i"))?.[0]);
clear();
await post(chef, "/api/ai/ask", { text: "Zeig mir, was im Krankenhaus Achdorf an Arbeiten offen sein könnte und was dort wichtig ist" });
step("eigenes Objekt „Krankenhaus Achdorf\" geht durch", sent().length > 0);

// 2. Sätze über andere, je Sprache: kein Aufruf, aber eine Antwort
const OTHERS = [
  ["de", "Lena ist krank"], ["de", "Lena ist krank, wer kann morgen einspringen?"], ["de", "Ben hatte gestern einen Unfall auf der Treppe, was muss ich tun?"], ["de", "Lena ist beim Arzt"], ["de", "Wie oft war Lena dieses Jahr krank?"], ["de", "Ist Ben noch im Krankenhaus eingeliefert?"], ["de", "Lena ist schwanger, wie plane ich sie ein?"],
  ["en", "Lena is sick, who can cover tomorrow?"], ["en", "Ben had an accident at work"], ["pl", "Lena jest chora"], ["pl", "Ben miał wypadek"], ["ru", "Лена заболела"], ["ru", "У Бена травма"], ["de", "لينا مريضة"], ["de", "Lena është e sëmurë"],
];
for (const [who, cookie] of [["Leitung", chef], ["Kraft", ben], ["Auftraggeber", kunde]]) {
  for (const [lang, text] of OTHERS) {
    clear();
    const r = await post(cookie, "/api/ai/ask", { text }, lang);
    step(`${who}: ${text}`, r.status === 200 && r.data.mode !== "ki" && String(r.data.reply || "").length > 10 && !sent().length, `${r.status} ${r.data.mode}: ${r.data.reply || r.data.error}`);
  }
}
clear();
const cover = await post(chef, "/api/ai/ask", { text: "Lena ist krank, wer kann morgen einspringen?" });
step("Vertretung ohne Modell: Vorschlag zum Bestätigen", Boolean(cover.data.pendingId) && /Ben/.test(cover.data.reply) && !sent().length, cover.data.reply);
if (cover.data.pendingId) { const done = await post(chef, "/api/ai/ask", { confirm: true, pendingId: cover.data.pendingId }); step("Bestätigt: Ben übernimmt", /Ben/.test(done.data.reply || "") && !(done.data.failed || []).length, done.data.reply); }
const list = await post(chef, "/api/ai/ask", { text: "Wer ist heute krank?" });
step("Leitung: „Wer ist heute krank?\" beantwortet der Server", /Lena Kraft/.test(list.data.reply) && !sent().length, list.data.reply);
const nosy = await post(ben, "/api/ai/ask", { text: "Wer ist heute krank?" });
step("Kraft erfährt es nicht", !/Lena/.test(nosy.data.reply || ""), nosy.data.reply);
const own = await post(lena, "/api/ai/ask", { text: "Ich bin krank" });
step("selbst krank: Weg zu Abwesenheiten", /Abwesenheiten/.test(own.data.reply), own.data.reply);
const voice = await post(chef, "/api/ai/ask", { text: "Lena ist krank", voice: true });
step("gesprochen gilt dasselbe", voice.data.mode !== "ki" && !sent().length);

// 3. Verlauf und Anhänge
clear();
await post(chef, "/api/ai/ask", { text: "Und was gibt es sonst noch Wichtiges für mich zu wissen in dieser Woche?", history: [{ role: "user", text: "Hallo" }, { role: "assistant", text: "Hallo!" }, { role: "user", text: "Lena ist krank" }, { role: "assistant", text: "Dann springt Ben für sie ein." }, { role: "user", text: "Danke" }, { role: "assistant", text: "Heute krankgemeldet: Lena Kraft." }] });
step("Verlauf: Satz und Antwort darauf fallen weg", sent().length > 0 && !SICK.test(payload()) && !/springt Ben/.test(payload()) && /Hallo/.test(payload()));
clear();
const csv = Buffer.from("Name;Tag;Info\nLena Kraft;03.01.2027;krank\nBen Maier;03.01.2027;Flur\n").toString("base64");
await post(chef, "/api/ai/ask", { text: "Lies bitte die Liste und sag mir, wer an welchem Tag dran ist", files: [{ name: "Krankmeldungen_2027.csv", data: csv }] });
step("Tabelle: nur die kranke Zelle fehlt", sent().length > 0 && !SICK.test(payload()) && /Flur/.test(payload()), payload().slice(0, 200));
clear();
const scan = await post(chef, "/api/ai/ask", { text: "Was steht hier drin, fass es kurz zusammen", images: [{ name: "Krankmeldung Lena.pdf", mediaType: "application/pdf", data: "JVBERi0=" }] });
step("PDF mit verräterischem Namen geht nicht hinaus", scan.data.mode !== "ki" && !sent().length, scan.data.reply);

// 4. Alle anderen Stellen mit Modell: erst die Gegenprobe, dann mit Krankheit
const both = async (what, path, ok, sick, okStatus = 500) => {
  clear(); const a = await post(chef, path, ok); const live = sent().length;
  clear(); const b = await post(chef, path, sick);
  step(`${what}: normal ruft es das Modell`, live > 0, `${a.status} ${JSON.stringify(a.data).slice(0, 120)}`);
  step(`${what}: mit Krankheit geht nichts hinaus`, !SICK.test(payload()) && b.status < okStatus, `${b.status}, ${sent().length} Aufrufe, ${JSON.stringify(b.data).slice(0, 140)}`);
};
const lists = { sites: ["Praxis Dr. Sommer", "Krankenhaus Achdorf"], people: ["Lena Kraft", "Ben Maier"] };
await both("Aufgabe", "/api/ai/task", { text: "Fenster putzen morgen für Ben", ...lists }, { text: "Ben macht morgen die Fenster, weil Lena krank ist", ...lists });
await both("Ansage", "/api/ai/announce", { text: "Schreib allen, dass morgen später geöffnet wird" }, { text: "Schreib allen, dass Лена заболела und Ben übernimmt" });
await both("Objekt", "/api/ai/site", { text: "Kanzlei Huber, Altstadt 3, Landshut, Schlüssel beim Pförtner" }, { text: "Kanzlei Huber, Altstadt 3, Landshut, Lena hatte dort einen Unfall" });
await both("Vorlage", "/api/templates/ai", { text: "§ 1 Der Vertrag beginnt am 1.2. Im Krankheitsfall gilt § 5.", instruction: "Mach daraus drei Stunden pro Woche" }, { text: "§ 1 Der Vertrag beginnt am 1.2.", instruction: "Trag ein, dass Lena Kraft im Januar krank war" });
await both("Wunsch", "/api/wishes", { text: "Ich möchte Krankmeldungen mit einem Foto hochladen können" }, { text: "Lena Kraft ist krank und ich finde die Taste für die Vertretung nicht" });
const room = await call(chef, "PUT", "/api/rooms", { site: "Praxis Dr. Sommer", rooms: [{ name: "WC" }, { name: "Küche" }, { name: "Flur" }] });
await both("Räume", "/api/rooms", { action: "tell", site: "Praxis Dr. Sommer", text: "Zuerst Küche, dann WC, Flur zuletzt" }, { action: "tell", site: "Praxis Dr. Sommer", text: "Zuerst WC, denn Lena hat Fieber" });
step("Räume angelegt", room.status === 200);
await both("Import aus Text", "/api/admin/import", { action: "read", text: "Mo 4.1. Lena Praxis Sommer 8-12, Di 5.1. Ben Kanzlei 9-11" }, { action: "read", text: "Mo 4.1. Lena krank\nDi 5.1. Ben Kanzlei 9-11" });
const dev = await post(chef, "/api/devices", { name: "Sauger Nord", kind: "Staubsauger" }), devId = dev.data.device?.id || dev.data.id;
clear();
const def = await call(chef, "PATCH", "/api/devices", { id: devId, action: "defect", text: "Kabel defekt. Ben hat sich daran verletzt." });
const defId = def.data.device?.defects?.at(-1)?.id || def.data.defect?.id;
await post(chef, "/api/devices/ai", { action: "estimate", id: devId, defectId: defId });
step("Gerät: Schätzung ohne den Unfall", sent().length > 0 && !SICK.test(payload()) && /Kabel defekt/.test(payload()), `${dev.status} ${def.status} ${payload().slice(-300, -100)}`);
clear();
await post(lena, "/api/corrections", { date: plus(-1), startTime: "08:00", endTime: "10:00", reason: "War beim Arzt und habe es vergessen", label: "Praxis Dr. Sommer" });
step("Nachtrag: der Grund bleibt hier", !sent().length || !/Arzt/.test(payload()));
clear();
await post(chef, "/api/ai/plan", { action: "draft", scope: "woche", start: today });
step("Plan-Entwurf ohne Krankheit", !SICK.test(payload()), `${sent().length} Aufrufe`);

// 5. Konnektor: was Claude, ChatGPT oder Gemini lesen
for (const [name, args] of [["stundello_updates", {}], ["stundello_times_list", {}], ["stundello_absences_list", {}], ["stundello_missing_list", {}], ["stundello_schedule_list", { forEmail: mail("lena") }], ["stundello_corrections_list", {}], ["stundello_tasks_list", {}], ["stundello_team_list", {}]]) {
  const text = await mcp(name, args);
  step(`Konnektor ${name}`, text.length > 10 && !SICK.test(text), text.match(new RegExp(`.{50}(?:${SICK.source}).{30}`, "i"))?.[0] || text.slice(0, 110));
}
const kinds = JSON.parse(await mcp("stundello_absences_list")).absences || [];
step("krank und sonstiges sehen für die KI gleich aus", kinds.length >= 2 && new Set(kinds.map((k) => k.kind)).size === 1, JSON.stringify(kinds.map((k) => k.kind)));

console.log(bad ? `${bad} von ${n} Fehler` : `Alle ${n} richtig.`);
process.exit(bad ? 1 : 0);
