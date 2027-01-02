/**
 * Punkte und Belohnungen sind in einer neuen Firma aus, bis die Leitung sie einschaltet (Stefan, 02.01.2027).
 * Prüft die Einstellung im Speicher und dass die Route sie beim Gründen setzt. Ohne Server.
 * Aufruf: npx tsx scripts/punkte-start-check.ts
 */
import { mkdtempSync, readFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const dir = mkdtempSync(join(tmpdir(), "punkte-start-"));
Object.assign(process.env, { SCHIFTA_DATA_BACKEND: "file", SCHIFTA_DATA_DIR: dir });

let bad = 0;
const check = (ok: boolean, what: string) => { console.log((ok ? "ok    " : "FEHLT ") + what); if (!ok) bad++; };

async function main() {
  const { gameSettings, saveGameSettings } = await import("../src/lib/game");
  const alt = await gameSettings("firma-von-frueher");
  check(alt.enabled === true, "Firma ohne gespeicherte Einstellung (Bestand): Punkte bleiben an");
  await saveGameSettings("neue-firma", { enabled: false });
  const neu = await gameSettings("neue-firma");
  check(neu.enabled === false, "Neue Firma: Punkte sind aus");
  check(neu.levels.length >= 2 && Object.keys(neu.points).length > 0, "Stufen und Punktwerte stehen trotzdem bereit");
  await saveGameSettings("neue-firma", { ...neu, enabled: true });
  check((await gameSettings("neue-firma")).enabled === true, "Die Leitung schaltet ein");

  const route = readFileSync(new URL("../src/app/api/company/route.ts", import.meta.url), "utf8");
  const create = route.slice(route.indexOf('if (action === "create")'), route.indexOf('if (action === "update")'));
  check(create.includes("await rewardsStartOff(own.id)"), "Gründen als bisherige Kraft: Punkte starten aus");
  check(create.includes("if (!existed && !user.demo) await rewardsStartOff(company.id)"), "Gründen als neue Leitung: Punkte starten aus, nie bei einer schon bestehenden oder einer Beispiel-Firma");
  check(route.includes("saveGameSettings(companyId, { enabled: false })"), "Gesetzt wird nur „aus“, sonst nichts");
}

main().then(() => { rmSync(dir, { recursive: true, force: true }); console.log(bad ? `${bad} Fehler` : "Alles richtig"); process.exit(bad ? 1 : 0); })
  .catch((e) => { rmSync(dir, { recursive: true, force: true }); console.error(e); process.exit(1); });
