/** Prüft lib/rooms-draft.ts: Räume und Reihenfolge aus einem Satz. */
import { draftRooms, fromModel } from "../src/lib/rooms-draft";
const have = [["1", "Behandlungsraum 1", ""], ["2", "WC", "Fugen"], ["3", "Empfang", ""], ["4", "Küche", ""], ["5", "Flur", ""]].map(([id, name, focus]) => ({ id, name, focus }));
const show = (d: ReturnType<typeof draftRooms>) => d.rooms.map((r) => r.name + (r.focus && r.focus !== have.find((h) => h.id === r.id)?.focus ? `(${r.focus})` : "") + (r.change ? `:${r.change}` : "")).join(" ") + (d.removed.length ? ` | weg ${d.removed.map((r) => r.name).join(",")}` : "");
const B = "Behandlungsraum 1";
const cases: [string, string][] = [
  ["Zuerst WC, dann Küche, Flur zuletzt", `WC:hoch Küche:hoch ${B} Empfang Flur`],
  ["WC zuerst, auf Kalk achten, dann Empfang", `WC(Auf Kalk achten):hoch Empfang:hoch ${B} Küche Flur`],
  ["Im WC bitte auf Armaturen und Fugen achten", `${B} WC(Auf Armaturen und Fugen achten):hinweis Empfang Küche Flur`],
  ["Die Küche auf Priorität A", `Küche:hoch ${B} WC Empfang Flur`],
  ["Flur weg", `${B} WC Empfang Küche | weg Flur`],
  ["Sauna dazu", `${B} WC Empfang Küche Flur Sauna:neu`],
  ["Es gibt noch eine Teeküche und ein Lager", `${B} WC Empfang Küche Flur Teeküche:neu Lager:neu`],
  ["Empfang vor dem WC", `${B} Empfang:hoch WC Küche Flur`],
  ["Tausche Küche und Flur", `${B} WC Empfang Flur:hoch Küche:runter`],
  ["Neuer Raum Archiv ganz unten", `${B} WC Empfang Küche Flur Archiv:neu`],
  ["Morgen ist der Empfang am wichtigsten, da kommt Besuch", `Empfang(Da kommt Besuch):hoch ${B} WC Küche Flur`],
  ["Zuerst WC, Flur zuletzt, Sauna dazu", `WC:hoch ${B} Empfang Küche Sauna:neu Flur`],
  ["Wie geht es dir", `${B} WC Empfang Küche Flur`],
  ["Der Empfang heißt jetzt Anmeldung", `${B} WC Anmeldung:name Küche Flur`],
  ["Toiletten ganz nach oben. Küche eins runter.", `WC:hoch ${B} Empfang Flur Küche:runter`],
  ["Küche, WC, Flur", `Küche:hoch WC Flur:hoch ${B} Empfang`],
  ["Behandlungsraum 1: Griffe und Lichtschalter desinfizieren", `${B}(Griffe und Lichtschalter desinfizieren):hinweis WC Empfang Küche Flur`],
];
let bad = 0;
for (const [say, want] of cases) { const got = show(draftRooms(say, have)); const ok = !want || got === want; if (!ok) bad++; console.log(ok ? (want ? "ok  " : "sieh") : "FALSCH", say, "→", got, ok ? "" : `\n        soll ${want}`); }
console.log("leer:", show(draftRooms("Empfang, WC, zwei Büros und die Küche", [])));
console.log("Modell:", show(fromModel(have, { rooms: [{ id: "4", name: "Küche" }, { name: "Keller", focus: "x" }], remove: ["5"] })!));
console.log(bad ? `${bad} falsch` : "alles richtig"); process.exit(bad ? 1 : 0);
