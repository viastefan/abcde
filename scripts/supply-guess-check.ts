// Putzmittel-Vorschlag ohne Sprachmodell: aus dem Namen folgen Art, Tuchfarbe und Hinweise.
import { guessSupply } from "../src/lib/ai/supply-read";
let bad = 0;
const ok = (n: string, c: boolean, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${x}`); if (!c) bad++; };
const wc = guessSupply("Domestos WC Gel");
ok("WC-Mittel: rotes Tuch, eigener Name bleibt", wc?.cloth === "rot" && wc?.name === "Domestos WC Gel" && (wc?.how || []).length > 0, JSON.stringify(wc));
ok("Fettlöser: grünes Tuch", guessSupply("Küchen Fettlöser")?.cloth === "gruen");
ok("Glasreiniger erkannt", guessSupply("Sidolin Fenster")?.use?.includes("Spiegel") === true);
ok("Unbekanntes bleibt offen", guessSupply("Xyz 3000") === null);
process.exit(bad ? 1 : 0);
