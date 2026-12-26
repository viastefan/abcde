/** Prüft, was Nello aus einem Satz für ein neues Objekt liest: npx tsx scripts/objekt-satz-check.ts */
import { draftFromText } from "../src/lib/ai/site-text";
const T: [string, string, string, string][] = [
  ["Praxis Landshut Schlüssel übergeben", "Praxis Landshut", "", "Schlüssel übergeben"],
  ["Praxis Bello Schlüssel übergeben", "Praxis Bello", "", "Schlüssel übergeben"],
  ["Praxis Sommer, Hauptstr. 5, Landshut, Schlüssel im Kasten", "Praxis Sommer", "Hauptstr. 5, Landshut", "Schlüssel im Kasten"],
  ["Kita Sonnenhof und der Schlüssel liegt beim Hausmeister", "Kita Sonnenhof", "", "Der Schlüssel liegt beim Hausmeister"],
  ["Büro Maier jeden Montag Fenster putzen", "Büro Maier", "", "Jeden Montag Fenster putzen"],
  ["Schlüsseldienst Huber", "Schlüsseldienst Huber", "", ""],
  ["Hotel Garten", "Hotel Garten", "", ""],
  ["Hundesalon Bello", "Hundesalon Bello", "", ""],
  ["Praxis Dr. Sommer in der Hauptstr. 5 Schlüssel beim Empfang", "Praxis Dr. Sommer", "Hauptstr. 5", "Schlüssel beim Empfang"],
  ["Büro Nord Alarmanlage beachten", "Büro Nord", "", "Alarmanlage beachten"],
  ["Autohaus Huber, 84028 Landshut", "Autohaus Huber", "84028 Landshut", ""],
  ["Fensterbau Schmid", "Fensterbau Schmid", "", ""],
  ["Haus 3 Tor B", "Haus 3 Tor B", "", ""],
];
let bad = 0;
for (const [text, name, address, note] of T) {
  const d = draftFromText(text);
  if (d.name !== name || d.address !== address || d.note !== note) { bad++; console.log("FALSCH:", text, "→", JSON.stringify(d)); }
}
console.log(`${T.length - bad} richtig, ${bad} falsch`);
process.exit(bad ? 1 : 0);
