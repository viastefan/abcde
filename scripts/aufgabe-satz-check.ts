/** Liest Nello aus einem Satz die Aufgabe richtig heraus? `npx tsx scripts/aufgabe-satz-check.ts` (kein Netz, kein Modell). */
import { healthIn, taskByRules, urgentIn } from "../src/lib/task-draft";

const SITES = ["Praxis Sommer", "Kita Nord", "Arztpraxis am Markt"], PEOPLE = ["Anna Berger", "Özlem Kaya", "Marco Weiß"];
let bad = 0;
const check = (what: string, ok: boolean, got?: unknown) => { if (!ok) bad++; console.log(`${ok ? "ok  " : "FEHL"} ${what}${ok ? "" : `  ${JSON.stringify(got)}`}`); };

let d = taskByRules("Morgen Fenster putzen in der Praxis Sommer, für Anna", SITES, PEOPLE);
check("Titel", d.titles[0] === "Fenster putzen", d); check("Tag", d.day === "morgen", d); check("Objekt", d.site === "Praxis Sommer", d); check("Person", d.who.join() === "Anna Berger", d); check("nicht dringend", !d.urgent, d);
d = taskByRules("Dringend: Müll raus in der Kita Nord, Özlem", SITES, PEOPLE);
check("dringend erkannt", d.urgent, d); check("das Wort steht nicht im Titel", d.titles[0] === "Müll raus", d); check("Name mit Umlaut", d.who.join() === "Özlem Kaya", d);
d = taskByRules("Übermorgen Treppenhaus wischen, das ist wichtig", SITES, PEOPLE);
check("übermorgen", d.day === "übermorgen", d); check("wichtig erkannt", d.urgent, d); check("Titel ohne Tag", d.titles[0] === "Treppenhaus wischen", d);
check("nicht dringend heißt nicht dringend", !urgentIn("Fenster putzen, ist nicht dringend")); check("eilt nicht", !urgentIn("Keller fegen, eilt nicht"));
check("auf Polnisch", urgentIn("Umyć okna, pilne")); check("auf Russisch", urgentIn("Помыть окна, срочно"));
check("Krankheit bleibt bei uns", healthIn("Anna ist krank, Marco macht die Küche", SITES)); check("Arztpraxis ist keine Krankheit", !healthIn("Boden wischen in der Arztpraxis am Markt", SITES));
console.log(bad ? `${bad} Fehler` : "alles gut"); process.exit(bad ? 1 : 0);
