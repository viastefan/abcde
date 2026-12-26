/** Prüft, was Nello aus einem Satz für eine Ansage liest. Aufruf: npx tsx scripts/ansage-check.ts */
import { draftAnnouncement } from "../src/lib/ansage-draft";
const now = new Date("2026-12-26T12:00:00Z"); // Samstag
const c = { sites: ["Praxis Dr. Sommer", "Büro am Stadtpark"], people: ["Kerstin Beispiel", "Marco Beispiel", "Lena Beispiel"], lang: "de" as const, now };
const cases: [string, Record<string, unknown>][] = [
  ["Ansage an alle: Der Schlüssel liegt ab morgen im Kasten", { body: "Der Schlüssel liegt ab morgen im Kasten.", sites: [], people: [], options: [], important: false }],
  ["Schreib eine Ansage an Kerstin und Marco, dass am Montag das Treffen ausfällt, wichtig", { body: "Kurze Info, dass am Montag das Treffen ausfällt.", people: ["Kerstin Beispiel", "Marco Beispiel"], important: true }],
  ["Sag allen in der Praxis: Bitte die Fenster schließen", { body: "Bitte die Fenster schließen.", sites: ["Praxis Dr. Sommer"] }],
  ["Frag alle, wer am Samstag arbeiten kann", { body: "Wer kann am Samstag arbeiten?", options: ["Ich kann", "Ich kann nicht"] }],
  ["Frag alle, ob sie zur Weihnachtsfeier kommen", { options: ["Ja", "Nein"], body: "Bitte sagt kurz Bescheid, ob sie zur Weihnachtsfeier kommen." }],
  ["In der Praxis Dr. Sommer ist der Schlüssel neu", { sites: [], body: "In der Praxis Dr. Sommer ist der Schlüssel neu." }],
  ["Kerstin kommt heute später", { people: [], body: "Kerstin kommt heute später." }],
  ["Ansage an alle: Morgen ist Glatteis, fahrt vorsichtig. Schick es morgen um 6 raus", { body: "Morgen ist Glatteis, fahrt vorsichtig.", publishDay: "2026-12-27", publishTime: "06:00" }],
  ["Sag allen in der Praxis: Morgen ist Glatteis, fahrt vorsichtig, wichtig. Schick es morgen um 6 raus", { body: "Morgen ist Glatteis, fahrt vorsichtig.", sites: ["Praxis Dr. Sommer"], important: true, publishTime: "06:00" }],
  ["Wichtig: Bitte alle Fenster schließen!", { body: "Bitte alle Fenster schließen!", important: true }],
  ["Der Parkplatz ist gesperrt, gilt bis Freitag", { body: "Der Parkplatz ist gesperrt.", until: "2027-01-01" }],
  ["Es gibt einen wichtigen Termin am Montag", { important: false, body: "Es gibt einen wichtigen Termin am Montag." }],
  ["Wann passt euch das Treffen?", { options: [] }],
];
let bad = 0;
for (const [text, want] of cases) {
  const got = draftAnnouncement(text, c) as unknown as Record<string, unknown>;
  const wrong = Object.entries(want).filter(([k, v]) => JSON.stringify(got[k]) !== JSON.stringify(v));
  if (wrong.length) { bad += 1; console.log("NEIN", text, "→", JSON.stringify(got)); } else console.log("ok ", text);
}
console.log(bad ? `${bad} falsch` : "alles richtig");
process.exit(bad ? 1 : 0);
