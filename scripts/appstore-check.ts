/**
 * Prüft die Beleg-Prüfung für den App Store (src/lib/appstore.ts) mit einer eigenen, nachgebauten Kette. Aufruf: npx tsx scripts/appstore-check.ts
 * Apples echte Belege gibt es erst mit Produkten in App Store Connect; hier zeigt sich, dass richtige Belege durchkommen und falsche nicht.
 */
import { execFileSync } from "child_process";
import { createPrivateKey, sign, X509Certificate } from "crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { appAktiv, appleInhalt, appProdukt, appRegal, firmaToken, produktVon, urteil, type AppKauf } from "../src/lib/appstore";
import type { Company } from "../src/lib/types";

let bad = 0;
const check = (ok: boolean, what: string) => { console.log(`${ok ? "ok   " : "FEHLT"} ${what}`); if (!ok) bad++; };
const dir = mkdtempSync(join(tmpdir(), "kette-"));
const f = (n: string) => join(dir, n);
const ssl = (...a: string[]) => execFileSync("openssl", a, { stdio: ["ignore", "pipe", "ignore"] });
function cert(name: string, issuer: string | null, ext: string) {
  ssl("ecparam", "-name", "prime256v1", "-genkey", "-noout", "-out", f(`${name}.key`));
  ssl("req", "-new", "-key", f(`${name}.key`), "-subj", `/CN=${name}`, "-out", f(`${name}.csr`));
  writeFileSync(f(`${name}.ext`), ext);
  ssl("x509", "-req", "-in", f(`${name}.csr`), "-days", "30", "-extfile", f(`${name}.ext`), "-out", f(`${name}.pem`), ...(issuer ? ["-CA", f(`${issuer}.pem`), "-CAkey", f(`${issuer}.key`), "-CAcreateserial"] : ["-signkey", f(`${name}.key`)]));
  return new X509Certificate(readFileSync(f(`${name}.pem`)));
}
const CA = "basicConstraints=critical,CA:TRUE\n", LEAF = "1.2.840.113635.100.6.11.1=ASN1:NULL\n", MID = "1.2.840.113635.100.6.2.1=ASN1:NULL\n";
const top = cert("top", null, CA), mid = cert("mid", "top", CA + MID), leaf = cert("leaf", "mid", LEAF);
const midPlain = cert("midplain", "top", CA), leafPlain = cert("leafplain", "midplain", LEAF);
const other = cert("other", null, CA);
const root = top.fingerprint256.replace(/:/g, "");
const jws = (o: object, key = "leaf", chain = [leaf, mid, top], alg = "ES256") => {
  const e = (x: object) => Buffer.from(JSON.stringify(x)).toString("base64url");
  const t = `${e({ alg, x5c: chain.map((c) => c.raw.toString("base64")) })}.${e(o)}`;
  return `${t}.${sign("sha256", Buffer.from(t), { key: createPrivateKey(readFileSync(f(`${key}.key`))), dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
};

const now = Date.now(), day = 86_400_000;
const firma = { id: "c1", name: "Glanzwerk", ownerEmail: "chef@x.de" } as Company;
const kauf = (x: Partial<AppKauf> = {}): AppKauf => ({ bundleId: "de.stundello.app", productId: "de.stundello.plus.5.monat", originalTransactionId: "100", transactionId: "100", expiresDate: now + 30 * day, appAccountToken: firmaToken("c1"), environment: "Production", signedDate: now, ...x });

const good = jws(kauf());
check(appleInhalt<AppKauf>(good, root)?.productId === "de.stundello.plus.5.monat", "echter Beleg wird gelesen");
check(appleInhalt(good) === null, "ohne Apples Stamm gilt nichts");
const [h, , s] = good.split(".");
check(appleInhalt(`${h}.${Buffer.from(JSON.stringify(kauf({ productId: "de.stundello.ultra.100.jahr" }))).toString("base64url")}.${s}`, root) === null, "veränderter Inhalt fällt durch");
check(appleInhalt(jws(kauf(), "other"), root) === null, "fremde Unterschrift fällt durch");
check(appleInhalt(jws(kauf(), "leaf", [leaf, mid, other]), root) === null, "fremder Stamm fällt durch");
check(appleInhalt(jws(kauf(), "leafplain", [leafPlain, midPlain, top]), root) === null, "Zertifikat ohne Apples Merkmal fällt durch");
check(appleInhalt(jws(kauf(), "leaf", [leaf, mid, top], "none"), root) === null, "Verfahren „none“ fällt durch");
check(appleInhalt(jws(kauf({ signedDate: now + day })), root) === null, "in der Zukunft unterschrieben fällt durch");
check(appleInhalt("a.b") === null && appleInhalt(null) === null && appleInhalt("x".repeat(70_000)) === null, "Unsinn fällt durch");

const ok = urteil(firma, kauf());
check(ok.ok && ok.tarif === "team" && ok.next.seats === 5 && ok.next.interval === "month", "Kauf schaltet Plus bis 5 frei");
check(!urteil({ ...firma, id: "c2" }, kauf()).ok, "gleicher Kauf zählt nicht für eine zweite Firma");
check(!urteil(firma, kauf({ appAccountToken: undefined })).ok, "Kauf ohne Kennzeichen der Firma zählt nicht");
check(!urteil(firma, kauf({ bundleId: "com.fremd" })).ok, "Kauf aus einer anderen App zählt nicht");
check(!urteil(firma, kauf({ productId: "de.stundello.gold.1.monat" })).ok, "unbekanntes Produkt zählt nicht");
check(!urteil(firma, kauf({ expiresDate: now - 4 * day })).ok, "abgelaufen zählt nicht");
check(urteil(firma, kauf({ expiresDate: now - day })).ok, "einen Tag drüber: Kulanz");
check(!urteil(firma, kauf({ revocationDate: now })).ok, "erstattet zählt nicht");
const with1 = { ...firma, appstore: ok.ok ? ok.next : undefined } as Company;
const up = urteil(with1, kauf({ productId: "de.stundello.ultra.10.monat", transactionId: "101", expiresDate: now + 31 * day }));
check(up.ok && up.tarif === "ultra", "Wechsel auf Ultra");
check(!urteil(with1, kauf({ isUpgraded: true })).ok, "abgelöster Kauf zählt nicht mehr");
check(!urteil(with1, kauf({ expiresDate: now + 2 * day })).ok, "alter Beleg überschreibt keinen neuen");
check(appAktiv(with1) && !appAktiv({ appstore: { ...with1.appstore!, ended: "x" } }) && !appAktiv({}), "läuft, beendet, nie gehabt");
const r = appRegal(firma, 6);
check(r.month.team?.id === "de.stundello.plus.10.monat" && r.year.ultra?.id === "de.stundello.ultra.10.jahr" && appRegal(firma, 101).month.team === null, "passende Größe je Team");
check(produktVon(appProdukt("ultra", 15, "year"))?.bis === 15, "Name des Produkts hin und zurück");
check(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/.test(firmaToken("c1")) && firmaToken("c1") !== firmaToken("c2"), "Kennzeichen ist eine gültige UUID");
console.log(bad ? `${bad} Fehler` : "Alles richtig"); process.exit(bad ? 1 : 0);
