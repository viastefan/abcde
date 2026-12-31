/**
 * Räume eines Objekts mit Priorität A bis F (Stefan, 15.12.2026). Die Reihenfolge
 * IST die Priorität: ganz oben A, danach B, C … ab dem sechsten F. Verschieben
 * genügt also. Ohne Server-Importe, gilt für Web und App.
 */
export type RoomKind = "bad" | "wc" | "dusche" | "kueche" | "buero" | "empfang" | "behandlung" | "flur" | "treppe" | "gruppe" | "umkleide" | "geraete" | "lager" | "sonst";
export type RoomPhoto = { id: string; url: string; at: string; by: string };
export type RoomDone = { by: string; name: string; at: string; photo?: string };
export type Room = { id: string; name: string; kind: RoomKind; /** Worauf es gerade ankommt. */ focus?: string; /** Zettel vom Team für die Nächsten in diesem Raum. */ note?: { text: string; name: string; at: string }; photos: RoomPhoto[]; /** Code des Raum-Schilds (lib/signs.ts), nur für die Leitung. */ sign?: string; /** Erledigt je Tag (YYYY-MM-DD). */ done: Record<string, RoomDone> };
export type RoomSheet = { siteId: string; siteName: string; rooms: Room[]; /** Raum-Schilder an; show = Kunden sehen den Tag der letzten Reinigung. */ signs?: { show: boolean }; updatedAt?: string; updatedBy?: string };

export const ROOM_KINDS: { id: RoomKind; name: string; re: RegExp }[] = [
  { id: "dusche", name: "Duschen", re: /dusch/i },
  { id: "wc", name: "WC", re: /wc|toilet|klo(?!st)/i },
  { id: "bad", name: "Bad", re: /bad|wasch|sanit/i },
  { id: "kueche", name: "Küche", re: /küche|kueche|teek|kantine/i },
  { id: "behandlung", name: "Behandlungsraum", re: /behandl|labor|(?<![a-zäöüß])op\b|untersuch/i },
  { id: "empfang", name: "Empfang", re: /empfang|warte|lobby|eingang|foyer/i },
  { id: "umkleide", name: "Umkleide", re: /umkleid|garderobe/i },
  { id: "geraete", name: "Trainingsfläche", re: /train|geräte|kurs/i },
  { id: "gruppe", name: "Gruppenraum", re: /gruppe|klasse|spiel|schlaf/i },
  { id: "buero", name: "Büro", re: /büro|buero|office|bespr|meeting/i },
  { id: "treppe", name: "Treppenhaus", re: /trepp|aufzug|lift/i },
  { id: "flur", name: "Flur", re: /flur|gang/i },
  { id: "lager", name: "Lager", re: /lager|keller|abstell|technik/i },
  { id: "sonst", name: "Raum", re: /./ },
];
export const kindOf = (name: string): RoomKind => ROOM_KINDS.find((k) => k.re.test(name))!.id;
export const LETTERS = ["A", "B", "C", "D", "E", "F"] as const;
export const letterOf = (i: number) => LETTERS[Math.min(i, 5)];
/** Eine Farbe, abgestuft: A volles Hellblau, danach immer heller (Stefan, 26.12.2026, 23:23). Gleich wie `RoomPriority` in der App. */
export const PRIO_COLORS = ["#4b9bf0", "#a9d0f9", "#cbe2fb", "#e0edfc", "#e5f1fe", "#eff1f4"];
export const colorOf = (i: number) => PRIO_COLORS[Math.min(i, 5)];
/** Weiß steht nur auf dem vollen Hellblau. */
export const glyphOf = (i: number) => (i === 0 ? "#ffffff" : "#141518");

/** Vorschlag zum Start, passend zum Objekt. */
export function starterRooms(site: string): string[] {
  if (/praxis|arzt|klinik|zahn/i.test(site)) return ["Behandlungsraum 1", "WC", "Empfang", "Küche", "Flur"];
  if (/kita|kinder|schule/i.test(site)) return ["WC", "Gruppenraum", "Küche", "Flur", "Büro"];
  if (/fitness|sport|studio/i.test(site)) return ["Duschen", "WC", "Umkleide", "Trainingsfläche", "Empfang"];
  if (/treppe|wohn|haus/i.test(site)) return ["Eingang", "Treppenhaus", "Aufzug", "Keller"];
  return ["WC", "Küche", "Empfang", "Büro", "Flur"];
}
