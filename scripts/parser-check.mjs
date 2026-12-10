#!/usr/bin/env node
/**
 * Parser-Unit-Checks für den regelbasierten Composer (src/lib/aiparse.ts).
 * Kompiliert die Lib-Dateien mit dem Projekt-TypeScript in ein Temp-
 * Verzeichnis im Projekt (damit Modul-Auflösung läuft) und prüft die
 * Erkennungen der Stufen 2 + 3 gegen Beispielsätze.
 *
 * Aufruf:  node scripts/parser-check.mjs
 * Exit-Code 0 = alle Checks bestanden.
 */
import { execFileSync } from "child_process";
import { mkdtempSync, rmSync } from "fs";
import { createRequire } from "module";
import { join } from "path";
import { fileURLToPath } from "url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const out = mkdtempSync(join(root, ".parser-check-"));
let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures += 1;
}

try {
  execFileSync(
    join(root, "node_modules", ".bin", "tsc"),
    [
      "src/lib/aiparse.ts",
      "--outDir", out,
      "--module", "commonjs",
      "--target", "es2022",
      "--jsx", "react-jsx",
      "--esModuleInterop",
      "--skipLibCheck",
      "--moduleResolution", "node",
    ],
    { cwd: root, stdio: "pipe" },
  );
  const require = createRequire(join(out, "aiparse.js"));
  const p = require(join(out, "aiparse.js"));

  const members = [
    { name: "Anna Beispiel", email: "anna@test.local" },
    { name: "Ben Beispiel", email: "ben@test.local" },
  ];

  /* Stufe 2 (Regression) */
  check("Abwesenheit erkennen", p.looksLikeAbsence("Beantrage Urlaub vom 12. bis 16. Januar"));
  check("Tausch erkennen", p.looksLikeSwap("Biete meine Schicht am Freitag zum Tausch an"));
  check("Verfügbarkeit erkennen", p.looksLikeAvailability("Ich kann samstags nicht"));
  const avail = p.parseAvailabilityText("Ich kann samstags nicht", members);
  check("Verfügbarkeit: Sa = off", avail.weekday === 5 && avail.mode === "off");

  /* Stufe 3 — 9.4 Zeit-Freigaben */
  check("Zeit-Freigabe erkennen", p.looksLikeTimeApproval("Gib die Zeiten von Anna für letzte Woche frei"));
  check("Zeit-Freigabe nicht mit Urlaub verwechseln", !p.looksLikeTimeApproval("Genehmige Annas Urlaub"));
  const ta = p.parseTimeApprovalText("Gib die Zeiten von Anna für letzte Woche frei", members);
  check("Zeit-Freigabe: Person + Entscheidung", ta.member?.email === "anna@test.local" && ta.decision === "freigegeben");
  check(
    "Zeit-Freigabe: letzte Woche ist ein abgeschlossener Bereich",
    Boolean(ta.from && ta.to && ta.from <= ta.to && ta.to < new Date().toISOString().slice(0, 10)),
    `${ta.from}..${ta.to}`,
  );
  const back = p.parseTimeApprovalText("Schick Annas Zeiten für diese Woche zurück: Startzeit war falsch", members);
  check(
    "Zurückschicken: Entscheidung + Kommentar",
    back.decision === "zurueck" && back.comment === "Startzeit war falsch",
  );
  const backNo = p.parseTimeApprovalText("Schick Annas Zeiten zurück", members);
  check("Zurückschicken ohne Kommentar meldet ein Problem", backNo.problems.length > 0);
  const noMember = p.parseTimeApprovalText("Gib die Zeiten frei", members);
  check("Zeit-Freigabe ohne Person meldet ein Problem", noMember.problems.length > 0 && !noMember.member);

  /* Stufe 3 — 9.5 Automationen */
  check("Automation erkennen (Freitags-Berichte)", p.looksLikeAutomationToggle("Schalte die Freitags-Berichte aus"));
  const auto1 = p.parseAutomationText("Schalte die Freitags-Berichte aus");
  check("Automation: weeklyReport aus", auto1.key === "weeklyReport" && auto1.enabled === false);
  const auto2 = p.parseAutomationText("Aktiviere die Schicht-Erinnerungen");
  check("Automation: shiftReminder an", auto2.key === "shiftReminder" && auto2.enabled === true);
  const auto3 = p.parseAutomationText("Rechnungs-Erinnerungen einschalten");
  check("Automation: invoiceReminder an", auto3.key === "invoiceReminder" && auto3.enabled === true);
  check("Automation nicht mit Plan verwechseln", !p.looksLikeAutomationToggle("Anna arbeitet Mo bis Fr von 8 bis 16 Uhr"));

  /* Stufe 3 — 9.6 Entscheidungen */
  check("Entscheidungs-Frage erkennen", p.looksLikeDecisions("Welche Entscheidungen sind offen?"));
  check("Entscheidungs-Frage erkennen (Festag)", p.looksLikeDecisions("Zeig mir die offenen Entscheidungen aus Festag"));
  check("Keine Fehl-Erkennung bei Alltagssatz", !p.looksLikeDecisions("Ich habe mich entschieden, morgen früher zu kommen"));
} finally {
  rmSync(out, { recursive: true, force: true });
}

console.log(failures === 0 ? "\nALLE PARSER-CHECKS BESTANDEN" : `\n${failures} CHECK(S) FEHLGESCHLAGEN`);
process.exit(failures === 0 ? 0 : 1);
