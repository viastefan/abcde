// Jeder Ordner mit Seiten in src/app braucht ein layout.tsx mit seiner Gestaltung: App-Seiten globals.css, Website-Seiten website.css (Auszug, siehe scripts/website-css.cjs). Läuft vor jedem Bauen.
import fs from "node:fs";
import { createRequire } from "node:module";
const { APP } = createRequire(import.meta.url)("./website-css.cjs"), fehler = [];
const seiten = (d) => fs.readdirSync(d, { withFileTypes: true }).some((e) => (e.isDirectory() ? seiten(`${d}/${e.name}`) : e.name === "page.tsx"));
if (fs.existsSync("src/app/page.tsx")) fehler.push("src/app/page.tsx: die Startseite liegt in src/app/(start)/page.tsx");
for (const e of fs.readdirSync("src/app", { withFileTypes: true })) {
  if (!e.isDirectory() || !seiten(`src/app/${e.name}`)) continue;
  const soll = APP.includes(e.name) ? "globals.css" : "website.css", l = `src/app/${e.name}/layout.tsx`;
  if (!fs.existsSync(l) || !fs.readFileSync(l, "utf8").includes(`"../${soll}"`)) fehler.push(`${l}: braucht  import "../${soll}";  (App-Ordner stehen in scripts/website-css.cjs unter APP)`);
}
if (fehler.length) { console.error("Gestaltung fehlt:\n" + fehler.join("\n")); process.exit(1); }
