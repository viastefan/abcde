/**
 * Prüft den Schalter „Hochstufen zum Testen frei" (src/lib/tarif-test.ts) und wie die Tarif-Route ihn benutzt.
 * Aufruf: npx tsx scripts/tarif-test-check.ts
 */
import { readFileSync } from "node:fs";
import { tarifTestFrei, testFreiFuer } from "../src/lib/tarif-test";

let bad = 0;
function step(name: string, ok: boolean) {
  if (!ok) bad += 1;
  console.log(`${ok ? "ok  " : "NEIN"} ${name}`);
}

const frei = { stripe: false, appstore: false };
step("Ohne Variable: aus", !tarifTestFrei({}) && !testFreiFuer(frei, {}));
step("Leer: aus", !tarifTestFrei({ TARIF_TEST_FREI: "" }) && !tarifTestFrei({ TARIF_TEST_FREI: "  " }));
step("0, nein, aus, false: aus", ["0", "nein", "aus", "false", "off", "x"].every((v) => !tarifTestFrei({ TARIF_TEST_FREI: v })));
step("1, true, an, ja, on: an", ["1", "true", "AN", " ja ", "On"].every((v) => tarifTestFrei({ TARIF_TEST_FREI: v })));
step("An und kein Abo: frei", testFreiFuer(frei, { TARIF_TEST_FREI: "1" }));
step("An, aber Stripe-Abo läuft: nicht frei", !testFreiFuer({ stripe: true, appstore: false }, { TARIF_TEST_FREI: "1" }));
step("An, aber App-Store-Abo läuft: nicht frei", !testFreiFuer({ stripe: false, appstore: true }, { TARIF_TEST_FREI: "1" }));
delete process.env.TARIF_TEST_FREI;
step("Ohne Angabe liest er die echte Umgebung, dort aus", !tarifTestFrei());
process.env.TARIF_TEST_FREI = "1";
step("Gesetzt in der echten Umgebung: an", tarifTestFrei());
delete process.env.TARIF_TEST_FREI;

// Die Route: weiter nur die Inhaberin, der Schalter umgeht nur die Kasse, nie ein laufendes Abo.
const route = readFileSync(new URL("../src/app/api/company/tarif/route.ts", import.meta.url), "utf8");
const patch = route.slice(route.indexOf("export async function PATCH"));
step("Wechseln bleibt bei der Inhaberin", patch.includes("companyOfOwner(me.email)") && patch.indexOf("companyOfOwner(me.email)") < patch.indexOf("testFreiFuer("));
step("App-Store-Abo wird vor dem Schalter abgewiesen", patch.indexOf("appAktiv(company)") > 0 && patch.indexOf("appAktiv(company)") < patch.indexOf("testFreiFuer("));
step("Schalter nie neben laufendem Stripe-Abo", patch.includes("testFreiFuer({ stripe: liveSub(company), appstore: false })"));
step("Beispiel-Firma zählt nicht als Test", patch.includes("!user.demo && testFreiFuer("));
step("Protokoll vermerkt den Test", patch.includes("Test ohne Zahlung"));
step("GET meldet testFrei an die Apps", route.includes("testFrei,") && route.includes("testFreiFuer({ stripe: liveSub(company), appstore: appAktiv(company) })"));
const lib = readFileSync(new URL("../src/lib/tarif-test.ts", import.meta.url), "utf8");
step("Der Schalter kennt Stripe nicht", !/from ["'](stripe|\.\/billing|@\/lib\/billing)["']/.test(lib));

console.log(bad ? `${bad} falsch` : "alles richtig");
process.exit(bad ? 1 : 0);
