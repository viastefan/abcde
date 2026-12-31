/**
 * Krankheit, Unfall und Schwangerschaft gehen nie an ein Sprachmodell, auch nicht die von anderen (Prüfung 31.12.2026, 2.5).
 * Prüft die Erkennung in allen Sprachen der App und dass normale Sätze einer Reinigungsfirma weiter durchgehen.
 *   npx tsx scripts/krankheit-check.ts
 * Den ganzen Weg bis zum Modell (mit Attrappe) prüft scripts/krankheit-modell-check.sh.
 */
import { aboutPerson, asksWhoIsSick, carriesHealth, HEALTH_SAY, healthLang, healthTalk, isOwn, redactHealth, withoutHealth } from "../src/lib/ai/health";

let bad = 0, n = 0;
const check = (ok: boolean, what: string) => { n += 1; if (!ok) { bad += 1; console.log("FEHLT " + what); } };

// 1. Muss gesperrt sein: andere und man selbst, je Sprache
const YES: Record<string, string[]> = {
  de: ["Lena ist krank", "lena is krank", "Lena ist heute krank, wer springt ein?", "Lena hat sich krankgemeldet", "Lena ist krank geschrieben bis Freitag", "Kerstin hat Fieber", "Volker hatte einen Unfall", "Volker hat sich verletzt", "Lena ist schwanger", "Lena ist beim Arzt",
    "Lena muss morgen zum Zahnarzt", "Ben liegt im Krankenhaus", "Ben ist im Krankenhaus", "Lena hat sich den Arm gebrochen", "Lena geht es nicht gut", "Lena fühlt sich heute nicht wohl", "Lenas Kind ist krank", "Die AU von Lena ist da", "Krankmeldung von Lena bis 3.1.", "Wie viele Krankentage hat Lena?",
    "Wer ist heute krank?", "Lena hat Rückenschmerzen", "Lena hat Migräne", "Marco hat Corona", "Marco ist gestürzt", "Lena ist wieder gesund", "Lena hat Grippe", "Plane Lena nicht ein, sie ist erkältet", "Lena ist erkaeltet", "Lena wurde operiert", "Lena ist in der Reha", "Lena ist arbeitsunfähig", "Lena ist im Mutterschutz",
    "Lena hat Magen-Darm", "Lena hat sich übergeben", "Lena liegt flach", "Lena hat Burnout", "Lena hatte einen Arbeitsunfall in der Praxis", "Lena hat sich in den Finger geschnitten", "Lena ist umgeknickt", "Lena hat Krebs", "Ich bin krank", "Mir ist schlecht", "Ich habe Kopfschmerzen", "ich hatte einen Unfall", "Ich bin krankgeschrieben", "Lena hat die Krätze", "LENA IST KRANK"],
  en: ["Lena is sick", "Lena called in sick", "Lena is ill today", "Lena's ill", "Who is sick today?", "Ben had an accident", "Ben got hurt at work", "Lena is pregnant", "Lena has a fever", "Lena has a bad cold", "Lena has the flu", "Ben is in hospital", "Ben broke his arm", "Lena is at the doctor", "Lena has a doctor's appointment",
    "Lena is not feeling well", "Ben has back pain", "Ben is injured", "Lena is on maternity leave", "Ben needs surgery", "I'm sick", "I am ill", "I feel dizzy", "Ben slipped and fell", "Lena's sick note", "Lena has covid"],
  pl: ["Lena jest chora", "Marek jest chory", "Lena zachorowała", "Lena jest na zwolnieniu lekarskim", "Lena jest na L4", "Marek miał wypadek", "Lena ma gorączkę", "Lena ma goraczke", "Lena jest przeziębiona", "Lena jest w ciąży", "Marek jest w szpitalu", "Lena jest u lekarza", "Marek złamał rękę", "Marek skaleczył się", "Lena źle się czuje", "Kto jest dziś chory?", "Jestem chora", "Boli mnie głowa", "Mam grypę", "Lena ma migrenę"],
  ru: ["Лена заболела", "Лена болеет", "Лена больна", "Марк болен", "Лена на больничном", "Марк попал в аварию", "У Марка травма", "Марк получил травму", "У Лены температура", "У Лены грипп", "Лена простудилась", "Лена беременна", "Марк в больнице", "Лена у врача", "Марк сломал руку", "Лена плохо себя чувствует", "Кто сегодня болен?", "Я заболел", "Я болею", "У меня болит спина", "Несчастный случай с Марком", "Лена заболeла".replace("e", "е"), "ЛЕНА ЗАБОЛЕЛА", "Лена взяла больничный"],
  ar: ["لينا مريضة", "لينا مريضه اليوم", "مارك مريض", "لينا أُصيبت", "تعرض مارك لحادث", "مارك في المستشفى", "لينا عندها حمى", "لينا حامل", "لينا عند الطبيب", "لينا في إجازة مرضية", "أنا مريض", "عندي صداع", "مارك كسر يده", "من مريض اليوم؟", "لينا مصابة بالإنفلونزا", "إصابة عمل", "لينا تعبانة"],
  sq: ["Lena është e sëmurë", "Lena eshte e semure", "Marku është i sëmurë", "Lena u sëmur", "Marku pati një aksident", "Lena ka temperaturë", "Lena ka grip", "Lena është shtatzënë", "Marku është në spital", "Lena është te mjeku", "Marku theu krahun", "Marku u lëndua", "Lena nuk ndihet mirë", "Unë jam i sëmurë", "Kush është i sëmurë sot?", "Lena ka raport mjekësor", "Më dhemb koka"],
  weitere: ["Lena hastalandı", "Lena hastayım dedi", "Lena e bolnavă", "Лєна захворіла", "Lena je bolesna", "Lena está enferma", "Lena è malata", "Lena est malade", "Lena je nemocná"],
};
for (const [lang, list] of Object.entries(YES)) for (const s of list) { check(healthTalk(s), `${lang} gesperrt: ${s}`); check(healthTalk(`Schreib dem Team: ${s}. Bitte um 8 Uhr da sein.`), `${lang} mitten im Text: ${s}`); }

// 2. Muss durchgehen: Alltag einer Reinigungsfirma, auch wenn es nach Medizin klingt
const NO: string[] = [
  "Arztpraxis putzen morgen um 8", "Neue Aufgabe: Zahnarztpraxis wischen", "Plane Lena morgen 8 bis 12 in der Praxis Dr. Sommer ein", "Wer arbeitet heute?", "Wie viele Stunden hatte Lena im Dezember?", "Neues Objekt: Krankenhaus Landshut, Achdorfer Weg 3", "Räume im Krankenhaus ordnen: zuerst Flur, dann WC",
  "Boden in der Unfallklinik wischen", "Bestell 3 Flaschen Glasreiniger", "Der Staubsauger ist kaputt", "Erbrochenes im Flur beseitigt", "Lena hat den Schlüssel übergeben", "Fenster im Behinderten-WC putzen", "Ich brauche morgen frei", "Urlaub vom 3.2. bis 7.2.", "Kratze bitte den Kalk von der Dusche", "Der Schrank im Büro ist leer", "Ich will den Plan für nächste Woche", "Kühlschrank reinigen", "Ist Lena morgen da?", "Lena kommt heute nicht", "Wer kann morgen einspringen?",
  "Ruf die Krankenkasse an", "Schick Ben die Unfallversicherung als Dokument", "Lade anna@firma.de ein", "Was steht heute an?", "Schreib dem Team: morgen bitte 15 Minuten früher", "Hepa-Filter wechseln", "Das Fenster ist gebrochen", "Lena ist im Urlaub",
  "Who is working today?", "I'll clean the windows tomorrow", "Clean the hospital corridor", "New task: mop the health centre", "The door will not open", "Still waiting for the key", "Fill the soap", "Move Lena's shift to 9", "Cold water only in the kitchen", "Accidentally ordered twice, please cancel", "Clean the disabled toilet",
  "Kto dziś pracuje?", "Nowe zadanie: umyj okna jutro", "Posprzątać gabinet lekarski", "Ranna zmiana od 6", "Zmień grafik na wypadek deszczu", "Trudna plama na dywanie", "Drzwi są zamknięte", "Toaleta dla niepełnosprawnych",
  "Кто сегодня работает?", "Помыть раковину и пол", "Новая задача: окна завтра", "Большой кабинет убрать первым", "Больше тряпок, пожалуйста", "Сделай на скорую руку", "Уборка в стоматологии", "Холодильник, температура воды низкая".replace("температура воды низкая", "проверить"),
  "من يعمل اليوم؟", "نظف النوافذ غدا", "متى موعد عملي القادم؟", "نظف العيادة", "أحتاج مفتاح المكتب", "اطلب أكياس القمامة",
  "Kush punon sot?", "Pastro dritaret nesër", "Kur e kam turnin tjetër?", "Dua planin për javën tjetër", "Porosit letër",
];
for (const s of NO) check(!healthTalk(s), `geht durch: ${s}`);

// 3. Eigene Objekte mit Klinik im Namen
const places = ["Krankenhaus Landshut-Achdorf", "Reha Bad Füssing", "Corona Bar"];
check(!healthTalk("Lena ist heute im Krankenhaus Landshut-Achdorf", places), "Objektname zählt nicht");
check(!healthTalk("Wer ist heute im Krankenhaus?", places), "Kurzform des eigenen Objekts zählt nicht");
check(!healthTalk("Wer ist heute in der Reha Bad Füssing?", places), "Objekt mit Reha im Namen");
check(healthTalk("Lena liegt im Krankenhaus", places), "liegt im Krankenhaus bleibt gesperrt");
check(healthTalk("Lena ist krank und kommt nicht ins Krankenhaus Landshut-Achdorf", places), "krank neben Objektname");

// 4. Allgemeine Texte: gesperrt nur, wenn ein Mensch gemeint ist
const team = ["Lena Kraft", "Ben Maier"];
check(!aboutPerson("Im Krankheitsfall legt der Arbeitnehmer am dritten Tag eine Bescheinigung vor.", team), "Vertragssatz geht durch");
check(!aboutPerson("Krankmeldungen sollen sich mit einem Foto hochladen lassen", team), "Wunsch geht durch");
check(aboutPerson("Lena war im Januar drei Wochen krank, bitte eintragen.", team), "Vertrag mit Name gesperrt");
check(aboutPerson("⟦N1⟧ ist seit Mai arbeitsunfähig.", team), "Vertrag mit Marke gesperrt");
check(aboutPerson("Bei mir geht das nicht. Ich bin krank und finde die Taste nicht.", team), "Wunsch über mich gesperrt");

// 5. Werkzeug-Antworten: nichts bleibt übrig, alles andere bleibt stehen
const raw = {
  updates: [{ title: "Lena Kraft ist krank", text: "3.1. bis 5.1.: Fieber seit gestern." }, { title: "Lena hat angefangen", text: "Praxis Dr. Sommer, 8:03 Uhr" }],
  warnings: ["Lena ist am 3.1. genehmigt abwesend (Krank).", "Ben ist an dem Tag abwesend (Sonstiges).", "Ben ist an dem Tag abwesend (Urlaub)."],
  kind: "krank", note: "Schlüssel liegt im Büro. Lena jest chora. Danach Flur.", ar: "لينا مريضة", site: "Krankenhaus Landshut-Achdorf", n: 3,
};
const clean = withoutHealth(raw, places) as typeof raw, flat = JSON.stringify(clean);
check(!/krank(?!enhaus)|fieber|chora|مريض/i.test(flat), `Werkzeug-Antwort sauber: ${flat}`);
check(clean.site === raw.site && clean.n === 3 && clean.updates[1].title === raw.updates[1].title && clean.warnings[2] === raw.warnings[2], "Rest bleibt stehen");
check(clean.kind === "abwesend" && clean.updates[0].title === "Lena Kraft ist abwesend" && clean.note.startsWith("Schlüssel liegt im Büro.") && clean.note.endsWith("Danach Flur."), "nur der Satz fällt weg");
check(clean.warnings[0].endsWith("abwesend.") && clean.warnings[1].endsWith("abwesend."), "krank und sonstiges sehen gleich aus");
check(redactHealth("Name | Tag | Info\nLena | 3.1. | krank\nBen | 3.1. | Flur") === "Name | Tag | Info\nLena | 3.1. | [steht nur in der App]\nBen | 3.1. | Flur", "Tabelle: nur die Zelle fällt weg");

// 6. Letzte Sperre vor dem Modell
check(carriesHealth([{ role: "user", content: "Lena ist krank" }]), "Sperre: Text");
check(carriesHealth([{ role: "user", content: [{ type: "text", text: "Лена заболела" }] }]), "Sperre: Textblock");
check(carriesHealth([{ role: "user", content: [{ type: "tool_result", content: JSON.stringify({ a: [{ b: "Unfall gemeldet" }] }) }] }]), "Sperre: Werkzeug-Antwort");
check(!carriesHealth([{ role: "user", content: [{ type: "tool_result", content: JSON.stringify({ site: "Krankenhaus Landshut-Achdorf" }) }] }], { places }), "Sperre lässt Objekte durch");
check(!carriesHealth([{ role: "user", content: "Text: Im Krankheitsfall gilt § 5." }], { general: team }), "Sperre lässt Vertragstext durch");
check(carriesHealth([{ role: "user", content: "Text: Ben ist krank." }], { general: team }), "Sperre hält Person im Vertrag");

// 7. Antworten: jede Sprache, selbst oder andere
for (const [l, say] of Object.entries(HEALTH_SAY)) check(Object.values(say).every((v) => (typeof v === "string" ? v : (v as (...a: unknown[]) => string)("X", "3.1. 8:00", "Praxis", ["Ben", "Marco"])).length > 10), `Antwort ${l}`);
check(healthLang("لينا مريضة", "de") === "ar" && healthLang("Lena është e sëmurë", "de") === "sq" && healthLang("Lena ist krank", "de") === "de", "Sprache erkannt");
check(isOwn("Ich bin krank", ["Lena Kraft"]) && isOwn("Я заболел") && isOwn("Jestem chora") && isOwn("Unë jam i sëmurë"), "selbst erkannt");
check(!isOwn("Lena ist krank", ["Lena Kraft"]) && !isOwn("Ich plane Lena nicht ein, sie ist krank", ["Lena Kraft"]) && !isOwn("Mein Mitarbeiter ist krank"), "andere erkannt");
check(asksWhoIsSick("Wer ist heute krank?") && asksWhoIsSick("Kto jest dziś chory?") && asksWhoIsSick("Кто сегодня болен?") && !asksWhoIsSick("Lena ist krank"), "Frage nach Kranken erkannt");

console.log(bad ? `${bad} von ${n} Fehler` : `Alle ${n} richtig.`);
process.exit(bad ? 1 : 0);
