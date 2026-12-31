/**
 * Automatische Rundgang-Zusammenfassung: kategorisiert Notizen per
 * Stichwort-Heuristik (der Nutzer kann die Kategorie jederzeit von Hand
 * setzen — seine Angabe gewinnt) und baut daraus einen strukturierten
 * Bericht: Dringendes zuerst, dann Mängel, dann der Rest.
 * Ehrlich: Das ist eine regelbasierte Verdichtung der erfassten Einträge,
 * keine freie KI-Formulierung — sie erfindet nichts dazu.
 */
import type { WalkCategory, Walkthrough } from "./types";

const URGENT_WORDS = [
  "dringend", "kaputt", "defekt", "gesprungen", "zerbrochen", "leck", "wasser", "gefahr",
  "notfall", "sofort", "brand", "schaden", "undicht", "ausgefallen", "funktioniert nicht",
];
const ISSUE_WORDS = [
  "dreckig", "schmutz", "fehlt", "leer", "mangel", "verbesser", "fleck", "staub",
  "abfall", "müll", "muell", "geruch", "nachfüllen", "nachfuellen", "wischen", "reinigen",
];

export function suggestCategory(note: string): WalkCategory {
  const text = note.toLowerCase();
  if (URGENT_WORDS.some((w) => text.includes(w))) return "dringend";
  if (ISSUE_WORDS.some((w) => text.includes(w))) return "mangel";
  return "ok";
}

export const CATEGORY_LABEL: Record<WalkCategory, string> = {
  ok: "In Ordnung",
  mangel: "Zu verbessern",
  dringend: "Dringend",
};

export function buildWalkSummary(walk: Walkthrough): { summary: string; counts: { ok: number; mangel: number; dringend: number } } {
  const counts = { ok: 0, mangel: 0, dringend: 0 };
  for (const e of walk.entries) counts[e.category] += 1;

  const fmtTime = (iso: string) =>
    new Date(iso).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" });

  const lines: string[] = [];
  lines.push(`Rundgang: ${walk.title}`);
  lines.push(`Datum: ${fmtDate(walk.startedAt)} · ${walk.entries.length} Einträge dokumentiert.`);
  lines.push(
    `Ergebnis: ${counts.dringend}× dringend, ${counts.mangel}× zu verbessern, ${counts.ok}× in Ordnung.`,
  );

  const section = (cat: WalkCategory, heading: string) => {
    // Räume nach Priorität: ein Mangel in Raum A steht vor einem in Raum D, Punkte ohne Raum am Ende.
    const items = walk.entries.filter((e) => e.category === cat).sort((a, b) => (a.prio ?? 9) - (b.prio ?? 9) || a.at.localeCompare(b.at));
    if (!items.length) return;
    lines.push("");
    lines.push(heading);
    for (const e of items) {
      lines.push(`– ${e.room ? `${e.room}${e.prio !== undefined ? ` [${"ABCDEF"[e.prio]}]` : ""}: ` : ""}${e.note} (${fmtTime(e.at)} Uhr${e.photoUrl ? ", Foto in der App" : ""})`);
    }
  };
  section("dringend", "Dringend:");
  section("mangel", "Zu verbessern:");
  section("ok", "In Ordnung:");

  const signed: [string, Walkthrough["signature"]][] = [["Unterschrieben", walk.signature], ["Unterschrift des Kunden", walk.clientSignature]];
  const names = signed.flatMap(([word, s]) => (s ? [`${word}: ${s.name}, ${fmtDate(s.signedAt)}, ${fmtTime(s.signedAt)} Uhr`] : []));
  if (names.length) lines.push("", ...names);

  return { summary: lines.join("\n"), counts };
}
