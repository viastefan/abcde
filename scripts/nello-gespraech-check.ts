/** Nachtragen (Antworten auf Rückfragen) und neues Objekt im Gespräch mit Nello: `npx tsx scripts/nello-gespraech-check.ts`. */
import { fillForm, type Fields } from "../src/lib/nello-form";
const sites = ["Praxis Dr. Sommer", "Büro am Stadtpark"], now = new Date("2026-12-30T04:00:00Z");
let bad = 0, ok = 0;
const check = (name: string, good: boolean, got?: unknown) => { if (good) ok++; else { bad++; console.log("✗", name, JSON.stringify(got)); } };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/* Nachtragen: die Frage nach dem Grund ist offen, davor Objekt und Pause. */
const open: Fields = { date: "2026-12-29", startTime: "08:00", endTime: "16:00", siteName: "Praxis Dr. Sommer", breakMinutes: 30 };
for (const lang of ["de", "en", "pl", "ru"] as const) {
  const q = fillForm("nachtrag", "", { sites, lang, now }, { have: open });
  check(`${lang}: fragt nach dem Grund`, q.ask?.field === "reason", q.ask);
  for (const o of q.ask?.options || []) {
    const r = fillForm("nachtrag", o.value, { sites, lang, now }, { have: open, asked: "reason" });
    check(`${lang}: Chip „${o.label}"`, r.ask === null && r.fields.reason === o.value, r.fields.reason);
  }
}
for (const words of ["Ich war beim Kunden", "Schlüssel", "Der Chef hat mich früher gerufen und ich hatte das Handy im Auto vergessen", "ja", "17 Uhr kam noch ein Notfall", "keine Ahnung"]) {
  const r = fillForm("nachtrag", words, { sites, lang: "de", now }, { have: open, asked: "reason" });
  check(`frei: ${words}`, r.ask === null && typeof r.fields.reason === "string" && String(r.fields.reason).length > 1, r);
}
// Ausführlicher Grund bleibt im Wortlaut.
const long = fillForm("nachtrag", "Ich habe mein Handy im Auto vergessen und konnte nicht starten", { sites, lang: "de", now }, { have: open, asked: "reason" });
check("Wortlaut bleibt", long.fields.reason === "Ich habe mein Handy im Auto vergessen und konnte nicht starten", long.fields.reason);
// Nur Grund getippt, Objekt und Pause noch offen: der Grund geht nicht verloren, die nächste Lücke wird gefragt.
const early = fillForm("nachtrag", "Akku war leer", { sites, lang: "de", now }, { have: { date: "2026-12-29", startTime: "08:00", endTime: "16:00" }, asked: "siteName" });
check("Grund vor der Frage", early.fields.reason === "Akku leer" && early.ask?.field === "siteName", early);
// Übersprungen und danach beantwortet.
const skip = fillForm("nachtrag", "Ich war beim Kunden", { sites, lang: "de", now }, { have: { date: "2026-12-29", startTime: "08:00", endTime: "16:00" }, asked: "reason", skipped: ["siteName", "breakMinutes"] });
check("nach Überspringen", skip.ask === null && skip.fields.reason === "Ich war beim Kunden", skip);
// Die App legt das im Blatt Gewählte über `have`: die Antwort zählt trotzdem.
const known = fillForm("nachtrag", "Neuer Grund", { sites, lang: "de", now }, { have: { ...open, reason: "Akku leer", siteName: "Büro am Stadtpark" }, asked: "reason" });
check("Antwort schlägt Bekanntes", known.fields.reason === "Neuer Grund" && known.fields.siteName === "Büro am Stadtpark", known.fields);

/* Neues Objekt */
function talk(says: string[], lang: "de" | "en" = "de", rooms = true) {
  let r = fillForm("objekt", "", { sites, lang, now, rooms });
  for (const s of says) r = fillForm("objekt", s, { sites, lang, now, rooms }, { have: r.fields, asked: r.ask?.field });
  return r;
}
check("beginnt beim Namen", talk([]).ask?.field === "name", talk([]).ask);
check("Art: Vorschlag zuerst", talk(["Kita Sonnenhof"]).ask?.options?.[0].value === "kita", talk(["Kita Sonnenhof"]).ask);
const all = talk(["Praxis Sommer", "praxis", "Hauptstraße 5, Landshut", "Unterhaltsreinigung und Fenster", "Empfang, zwei Behandlungsräume und WC", "anna at beispiel punkt de"]);
check("alles", all.ask === null && same(all.fields, { name: "Praxis Sommer", kind: "praxis", address: "Hauptstraße 5, Landshut", services: ["unterhalt", "fenster"], rooms: ["Empfang", "Zwei Behandlungsräume", "WC"], team: ["anna@beispiel.de"] }), all);
const both = talk(["Büro Huber, Bahnhofstraße 3, 84028 Landshut"]);
check("Name und Adresse", both.fields.name === "Büro Huber" && both.fields.address === "Bahnhofstraße 3, 84028 Landshut" && both.ask?.field === "kind", both);
const none = talk(["Halle 7", "lager", "Am Ring 1", "grund", "keine", "niemand"]);
check("keine Räume, niemand", none.ask === null && none.fields.rooms === "keine" && none.fields.team === "keine", none);
const free = talk(["Halle 7", "lager", "Am Ring 1", "bau"], "de", false);
check("ohne Räume im freien Tarif", free.ask?.field === "team", free);
check("Reinigung unbekannt bleibt offen", talk(["A", "buero", "Weg 1", "irgendwas"]).ask?.field === "services");
for (const lang of ["de", "en"] as const) for (const o of talk(["Büro"], lang).ask?.options || []) check(`Art-Chip ${lang} ${o.label}`, talk(["Büro", o.value], lang).fields.kind === o.value && talk(["Büro", o.label], lang).fields.kind === o.value, [o, talk(["Büro", o.label], lang).fields.kind]);

/* Name aus einem Satz und Nachfrage (Stefan, 30.12.2026, 20:18) */
const heard = talk(["Das Projekt heißt 38 Tage"]);
check("Name aus Satz", heard.fields.name === "38 Tage" && heard.ask?.field === "nameSure" && /38 Tage/.test(heard.ask?.question || ""), heard);
check("Ja bestätigt", talk(["Das Projekt heißt 38 Tage", "ja"]).ask?.field === "kind", talk(["Das Projekt heißt 38 Tage", "ja"]));
const wrong = talk(["Das Projekt heißt 38 Tage", "nein"]);
check("Nein fragt neu", wrong.ask?.field === "name", wrong);
// Die App schickt den alten Namen als bekannt wieder mit: trotzdem neu fragen.
const stale = fillForm("objekt", "nein", { sites, lang: "de", now }, { have: { name: "38 Tage", nameGuess: true }, asked: "nameSure" });
const again = fillForm("objekt", "Studio Nord", { sites, lang: "de", now }, { have: { ...stale.fields, name: "38 Tage" }, asked: "name" });
check("Alter Name aus der App stört nicht", stale.ask?.field === "name" && again.fields.name === "Studio Nord" && again.ask?.field === "kind", [stale, again]);
const fixed = talk(["Das Projekt heißt 38 Tage", "nein", "38 Tage Fitness"]);
check("Neu getippt gilt ohne Nachfrage", fixed.fields.name === "38 Tage Fitness" && fixed.ask?.field === "kind", fixed);
const direct = talk(["Das Projekt heißt 38 Tage", "39 Tage"]);
check("Richtiger Name statt Ja", direct.fields.name === "39 Tage" && direct.ask?.field === "kind", direct);
check("Schlichter Name ohne Nachfrage", talk(["Praxis Sommer"]).ask?.field === "kind", talk(["Praxis Sommer"]));
check("Neues Objekt: Name", talk(["Neues Objekt: Halle 9"]).fields.name === "Halle 9", talk(["Neues Objekt: Halle 9"]));

console.log(`${ok} richtig, ${bad} falsch`); process.exit(bad ? 1 : 0);
