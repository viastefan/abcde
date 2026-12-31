/** Objekt aus dem Text einer Datei (lib/ai/site-text, draftFromDocument): `npx tsx scripts/objekt-datei-check.ts` */
import { draftFromDocument, PRIVATE_DOC, PRIVATE_TEXT } from "../src/lib/ai/site-text";

let bad = 0;
const ok = (name: string, good: boolean, extra: unknown = "") => { console.log(`${good ? "PASS" : "FEHLT"} ${name}${extra ? ` ${JSON.stringify(extra)}` : ""}`); if (!good) bad += 1; };

const vertrag = `Reinigungsvertrag
zwischen
Glanzwerk GmbH, Lindenweg 3, 84036 Kumhausen
(Auftragnehmer)
und
Auftraggeber: Injoy Altötting GmbH
Trostberger Str. 12
84503 Altötting

§ 1 Leistung
Unterhaltsreinigung und Fensterreinigung`;
const a = draftFromDocument(vertrag);
ok("Auftraggeber statt eigener Firma", a?.name === "Injoy Altötting GmbH" && a.address === "Trostberger Str. 12, 84503 Altötting", a);
ok("Leistungen erkannt", Boolean(a?.services.includes("unterhalt") && a.services.includes("fenster")), a?.services);

const b = draftFromDocument("Angebot 2026-17\nKunde: Dr. Sommer, Marktplatz 1, 84503 Altötting\nObjekt: Praxis Dr. Sommer, Bahnhofstraße 5, 84503 Altötting\n1. Treppenhaus wöchentlich");
ok("Objekt geht vor Kunde", b?.name === "Praxis Dr. Sommer" && b.address === "Bahnhofstraße 5, 84503 Altötting", b);

const c = draftFromDocument("Einsatzort\nBüro am Stadtpark\nParkallee 7\n84028 Landshut\nZeiten: Mo bis Fr");
ok("Überschrift allein in der Zeile", c?.name === "Büro am Stadtpark" && c.address === "Parkallee 7, 84028 Landshut", c);

ok("Ohne Angabe nichts raten", draftFromDocument("Rechnung\nGlanzwerk GmbH, Lindenweg 3, 84036 Kumhausen\nBetrag 120 €") === null);
ok("Arbeitsvertrag geht nie ans Modell", PRIVATE_DOC.test("Arbeitsvertrag, Stundenlohn 15,50 €") && !PRIVATE_DOC.test(vertrag));
ok("Klinik ist ein Objekt, Krankheit nicht", !PRIVATE_TEXT.test("Krankenhaus Landshut, Klinik am Park") && PRIVATE_TEXT.test("Lena ist krank"));
if (bad) process.exit(1);
