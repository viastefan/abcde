/** Feiertage je Ort: `npx tsx scripts/feiertage-check.ts`. */
import { holidaysOf } from "../src/lib/holidays";
import { choicesOf, cleanRegion, STATES, stateName } from "../src/lib/region";
let bad = 0;
const ok = (was: string, gut: boolean, mehr = "") => { console.log(gut ? "✓" : "✗", was, gut ? "" : mehr); if (!gut) bad++; };
const tage = (state: string) => [...holidaysOf(2027, { country: "DE", state }).keys()];
ok("Bayern: 15. August frei, 8. August nicht", tage("BY").includes("2027-08-15") && !tage("BY").includes("2027-08-08"));
ok("Bayern hat 13 Tage", tage("BY").length === 13, String(tage("BY").length));
ok("Nürnberg: ohne 15. August, sonst wie Bayern", !tage("BY-N").includes("2027-08-15") && tage("BY-N").length === 12 && tage("BY-N").includes("2027-01-06") && tage("BY-N").includes("2027-11-01"));
ok("Augsburg: 8. und 15. August", tage("BY-A").includes("2027-08-08") && tage("BY-A").includes("2027-08-15") && tage("BY-A").length === 14);
ok("Berlin und Saarland unverändert", tage("BE").length === 10 && tage("SL").includes("2027-08-15"));
ok("Kleinbuchstaben und Unsinn", cleanRegion({ country: "DE", state: "by-a" })?.state === "BY-A" && cleanRegion({ country: "DE", state: "BY-X" }) === null && cleanRegion({ country: "AT", state: "BY-A" }) === null);
ok("Name", stateName({ country: "DE", state: "BY-N" }) === "Bayern ohne 15. August");
ok("Auswahl: Ausnahmen stehen direkt hinter Bayern", choicesOf("DE").map(([id]) => id).join().includes("BY,BY-N,BY-A,BE") && STATES.DE.length === 16);
process.exit(bad ? 1 : 0);
