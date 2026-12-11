/**
 * Lizenzen generieren (Bündel 10): Liest die ECHTEN Produktions-
 * Abhängigkeiten aus node_modules (Name, Version, Lizenz, Autor) und
 * schreibt sie als Daten-Modul für die Einstellungs-Seite „Lizenzen".
 * Aufruf: node scripts/gen-licenses.mjs — nach Dependency-Änderungen
 * erneut laufen lassen.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const deps = Object.keys(pkg.dependencies || {}).sort();

const entries = [];
for (const name of deps) {
  const p = join(root, "node_modules", name, "package.json");
  if (!existsSync(p)) continue;
  const info = JSON.parse(readFileSync(p, "utf8"));
  const license =
    typeof info.license === "string"
      ? info.license
      : info.license?.type || (Array.isArray(info.licenses) ? info.licenses.map((l) => l.type).join(" / ") : "—");
  const author =
    typeof info.author === "string"
      ? info.author.replace(/\s*<[^>]*>/g, "").replace(/\s*\([^)]*\)/g, "").trim()
      : info.author?.name || "";
  entries.push({ name, version: info.version || "", license, author });
}

const out = `/**
 * Open-Source-Lizenzen (Bündel 10) — GENERIERT aus den echten
 * Produktions-Abhängigkeiten (scripts/gen-licenses.mjs). Nicht von
 * Hand pflegen; nach Dependency-Änderungen neu generieren.
 */
export type LicenseEntry = { name: string; version: string; license: string; author?: string };

export const LICENSES: LicenseEntry[] = ${JSON.stringify(entries, null, 2)};
`;
writeFileSync(join(root, "src/lib/licenses-data.ts"), out);
console.log(`Lizenzen geschrieben: ${entries.length} Pakete.`);
