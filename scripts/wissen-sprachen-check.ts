/** Prüft: jeder Satz aus Kursen, Regeln und Gesetzen (lib/wissen.ts) ist übersetzt. `npx tsx scripts/wissen-sprachen-check.ts` */
import { COURSES, LAWS, RULE_CARDS } from "../src/lib/wissen";
import { wissenIn } from "../src/lib/wissen-tx";

const texts = (v: unknown, key = ""): string[] =>
  typeof v === "string" ? (["id", "icon", "tone", "url", "source"].includes(key) ? [] : [v])
  : Array.isArray(v) ? v.flatMap((x) => texts(x, key))
  : v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => texts(x, k)) : [];
const all = { COURSES, LAWS, RULE_CARDS }, de = texts(all);
/** Bleibt in jeder Sprache gleich. */
const SAME = new Set(["21.40 CHF"]);
let bad = 0;
for (const lang of ["en", "pl", "ru"] as const) {
  const to = texts(wissenIn(lang, all));
  const open = de.filter((s, i) => to[i] === s && !SAME.has(s));
  // Zahlen müssen in jeder Sprache dieselben sein (Beträge, Stunden, Fristen).
  const nums = (s: string) => (s.match(/\d+/g) || []).map(Number).sort((a, b) => a - b).join(",");
  const off = de.filter((s, i) => nums(s.replace(/100\s000/g, "100000")) !== nums(to[i].replace(/100[\s,]000/g, "100000")));
  console.log(`${lang}: ${de.length - open.length} von ${de.length} übersetzt, Zahlen abweichend: ${off.length}`);
  open.forEach((s) => console.log("  fehlt:", s.slice(0, 80)));
  off.forEach((s) => console.log("  Zahl:", s.slice(0, 80), "→", to[de.indexOf(s)].slice(0, 80)));
  bad += open.length + off.length;
}
process.exit(bad ? 1 : 0);
