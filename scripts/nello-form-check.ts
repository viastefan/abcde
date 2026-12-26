/** Prüft, dass Nello die Formulare richtig ausfüllt: `npx tsx scripts/nello-form-check.ts`. */
import { fillForm, type Fields, type Topic } from "../src/lib/nello-form";
const sites = ["Praxis Dr. Sommer", "Büro am Stadtpark", "Kita Sonnenhof"], now = new Date("2026-12-26T09:15:00Z"); // Samstag
let bad = 0, ok = 0;
function talk(topic: Topic, says: string[], want: Fields, ask: string | null, lang: "de" | "en" | "pl" | "ru" = "de") {
  let have: Fields = {}, asked: string | undefined, r = fillForm(topic, says[0], { sites, lang, now });
  for (const s of says.slice(1)) { have = r.fields; asked = r.ask?.field; r = fillForm(topic, s, { sites, lang, now }, { have, asked }); }
  const miss = Object.entries(want).filter(([k, v]) => JSON.stringify(r.fields[k]) !== JSON.stringify(v));
  if (miss.length || (r.ask?.field ?? null) !== ask) { bad++; console.log("✗", topic, says, "\n   erwartet", Object.fromEntries(miss), "Frage", ask, "\n   bekam   ", r.fields, "Frage", r.ask?.field ?? null); } else ok++;
}
talk("nachtrag", ["Gestern von 8 bis 12 Uhr in der Praxis, hab vergessen zu starten"], { date: "2026-12-25", startTime: "08:00", endTime: "12:00", siteName: "Praxis Dr. Sommer", reason: "Starten vergessen" }, null);
talk("nachtrag", ["Am Donnerstag war ich in der Kita", "halb acht", "bis 16 Uhr 15", "30", "Akku war leer"], { date: "2026-12-24", startTime: "07:30", endTime: "16:15", breakMinutes: 30, siteName: "Kita Sonnenhof", reason: "Akku leer" }, null);
talk("nachtrag", ["Am 23.12. ab 9 Uhr drei Stunden Büro, weil das Tablet kaputt war"], { date: "2026-12-23", startTime: "09:00", endTime: "12:00", siteName: "Büro am Stadtpark", reason: "Das Tablet kaputt war" }, null);
talk("nachtrag", ["heute 6:30 bis 14:45 mit 45 Minuten Pause"], { date: "2026-12-26", startTime: "06:30", endTime: "14:45", breakMinutes: 45 }, "siteName");
talk("nachtrag", ["Ich will was nachtragen"], {}, "date");
talk("abwesenheit", ["Ich brauche Urlaub vom 12. bis 16. Januar"], { kind: "urlaub", from: "2027-01-12", to: "2027-01-16" }, null);
talk("abwesenheit", ["Ich bin krank bis Dienstag"], { kind: "krank", from: "2026-12-26", to: "2026-12-29" }, null);
talk("abwesenheit", ["Ab Montag Urlaub", "eine Woche ist zu viel, bis Mittwoch"], { kind: "urlaub", from: "2026-12-28", to: "2026-12-30" }, null);
talk("abwesenheit", ["Am 7. Januar frei wegen Umzug", "nur der Tag"], { kind: "sonstiges", from: "2027-01-07", to: "2027-01-07", note: "Umzug" }, null);
talk("abwesenheit", ["Morgen krank", "nur der tag"], { kind: "krank", from: "2026-12-27", to: "2026-12-27" }, null);
talk("beanstandung", ["In der Kita ist die Küche nicht sauber, der Boden klebt"], { siteName: "Kita Sonnenhof", room: "Küche" }, null);
talk("beanstandung", ["Der Mülleimer ist nicht geleert", "Büro am Stadtpark", "Besprechungsraum"], { siteName: "Büro am Stadtpark", room: "Besprechungsraum", text: "Der Mülleimer ist nicht geleert" }, null);
talk("material", ["Für die Praxis Dr. Sommer brauchen wir dringend zwei Flaschen Glasreiniger, 5 Rollen Müllbeutel und Mopps"], { siteName: "Praxis Dr. Sommer", urgent: true, items: [{ label: "Glasreiniger", qty: "2 Flaschen" }, { label: "Müllbeutel", qty: "5 Rollen" }, { label: "Mopps", qty: "" }] }, null);
talk("material", ["Handschuhe und Seife", "die Kita"], { siteName: "Kita Sonnenhof", items: [{ label: "Handschuhe", qty: "" }, { label: "Seife", qty: "" }] }, null);
talk("unfall", ["In der Praxis auf der Treppe ausgerutscht", "das linke Knie", "nur gekühlt", "Kerstin"], { siteName: "Praxis Dr. Sommer", place: "Auf der Treppe", injury: "Das linke Knie", care: "erstehilfe", witnesses: "Kerstin" }, null);
talk("nachtrag", ["Yesterday from 8 to 12 at the Kita, forgot to start"], { date: "2026-12-25", startTime: "08:00", endTime: "12:00", siteName: "Kita Sonnenhof", reason: "Forgot to start" }, null, "en");
talk("nachtrag", ["Wczoraj od 8 do 12, Kita, zapomniałem"], { date: "2026-12-25", startTime: "08:00", endTime: "12:00", siteName: "Kita Sonnenhof" }, null, "pl");
talk("nachtrag", ["Вчера с 8 до 12, Kita, забыл начать"], { date: "2026-12-25", startTime: "08:00", endTime: "12:00", siteName: "Kita Sonnenhof" }, null, "ru");
talk("auftrag", ["Ich brauche morgen von 17 bis 20 Uhr zwei Leute für die Praxis, Unterhaltsreinigung, 22 Euro die Stunde", "Schlüssel liegt beim Empfang"], { siteName: "Praxis Dr. Sommer", date: "2026-12-27", startTime: "17:00", endTime: "20:00", spots: 2, kind: "unterhalt", amount: 22, payType: "stunde", note: "Schlüssel liegt beim Empfang" }, null);
talk("auftrag", ["Am Montag fehlt jemand in der Kita", "8", "11:00", "glas", "20", "nichts"], { siteName: "Kita Sonnenhof", date: "2026-12-28", startTime: "08:00", endTime: "11:00", spots: 1, kind: "glas", amount: 20, note: "Nichts Besonderes" }, null);
talk("auftrag", ["Hilfe gesucht", "Büro am Stadtpark", "gestern"], { siteName: "Büro am Stadtpark" }, "date");
talk("auftrag", ["Fenster putzen im Büro am 5. Januar ab 9 Uhr vier Stunden, pauschal 120 Euro"], { siteName: "Büro am Stadtpark", date: "2027-01-05", startTime: "09:00", endTime: "13:00", kind: "glas", amount: 120, payType: "fest" }, "spots");
console.log(`${ok} richtig, ${bad} falsch`); process.exit(bad ? 1 : 0);
