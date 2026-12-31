/**
 * Vor Ort am Objekt (Stefan, 15.12.2026): Reinigungsart, Putzmittel mit
 * Anleitung und das Farbsystem der Tücher. Ohne Server-Importe.
 */
export type ClothColor = "rot" | "gelb" | "blau" | "gruen";
/** Weitere Farben, die ein Betrieb zusätzlich vergeben kann (Stefan, 30.12.2026: „wenn der Putzlappen lila ist"). Sie zählen nur, wenn
 *  eine Aufgabe dabeisteht. */
export type ExtraCloth = "lila" | "orange" | "pink" | "tuerkis" | "braun" | "grau" | "weiss" | "schwarz";
export type ServiceId = "unterhalt" | "grund" | "fenster" | "treppenhaus" | "sanitaer" | "praxis" | "kueche" | "teppich" | "bau" | "fassade" | "aussen" | "sonder";
/** lastDone: zuletzt gemacht, snooze: bis dahin nicht erinnern (lib/service-due.ts). */
export type Service = { id: ServiceId; rhythm?: string; lastDone?: string; snooze?: string };
export type Supply = { id: string; name: string; use: string; how: string[]; ph?: "sauer" | "neutral" | "alkalisch"; cloth?: ClothColor; caution?: string; place?: string; photoUrl?: string };
export type OnSite = { services: Service[]; supplies: Supply[]; cloths: Record<ClothColor, string> & Partial<Record<ExtraCloth, string>>; updatedAt?: string; updatedBy?: string };

export const SERVICES: { id: ServiceId; name: string; text: string; icon: string }[] = [
  { id: "unterhalt", name: "Unterhaltsreinigung", text: "Regelmäßig: Böden, Flächen, Sanitär, Müll", icon: "aufgaben" },
  { id: "grund", name: "Grundreinigung", text: "Gründlich bis in die Ecken, alte Schichten runter", icon: "wischmop" },
  { id: "fenster", name: "Fensterreinigung", text: "Glas, Rahmen und Falze", icon: "objekte" },
  { id: "treppenhaus", name: "Treppenhaus", text: "Stufen, Geländer, Eingang", icon: "home" },
  { id: "sanitaer", name: "Sanitärreinigung", text: "WC, Waschräume, Duschen", icon: "freigabe" },
  { id: "praxis", name: "Praxis und Hygiene", text: "Mit Desinfektion nach Plan", icon: "kontrolle" },
  { id: "kueche", name: "Küche und Gastro", text: "Fett, Geräte, Abzug", icon: "preise" },
  { id: "teppich", name: "Teppich und Polster", text: "Saugen, Flecken, Sprühextraktion", icon: "dokumente" },
  { id: "bau", name: "Bauendreinigung", text: "Staub, Kleber, Farbreste nach dem Bau", icon: "geraet" },
  { id: "fassade", name: "Fassade und Photovoltaik", text: "Außenflächen und Module", icon: "uhr" },
  { id: "aussen", name: "Außen und Winterdienst", text: "Wege, Parkplatz, Schnee", icon: "rundgang" },
  { id: "sonder", name: "Sonderreinigung", text: "Alles, was nicht im Plan steht", icon: "sanduhr" },
];
export const RHYTHMS = ["täglich", "mehrmals pro Woche", "wöchentlich", "alle zwei Wochen", "monatlich", "jedes Quartal", "halbjährlich", "jährlich", "einmalig"];

export const CLOTHS: { id: ClothColor; name: string; hex: string; text: string }[] = [
  { id: "rot", name: "Rot", hex: "#d9413a", text: "Toilette und Urinal" },
  { id: "gelb", name: "Gelb", hex: "#efb52a", text: "Waschbecken, Fliesen, Armaturen" },
  { id: "blau", name: "Blau", hex: "#3478e5", text: "Tische, Türen, Oberflächen" },
  { id: "gruen", name: "Grün", hex: "#35a35f", text: "Küche, in Praxen Patientenbereich" },
];
export const MORE_CLOTHS: { id: ExtraCloth; name: string; hex: string }[] = [
  { id: "lila", name: "Lila", hex: "#8e5ce6" }, { id: "orange", name: "Orange", hex: "#f08a24" }, { id: "pink", name: "Pink", hex: "#e25c9b" },
  { id: "tuerkis", name: "Türkis", hex: "#18a3a3" }, { id: "braun", name: "Braun", hex: "#8a6240" }, { id: "grau", name: "Grau", hex: "#8a929c" },
  { id: "weiss", name: "Weiß", hex: "#e9ebee" }, { id: "schwarz", name: "Schwarz", hex: "#2a2d33" },
];
export const DEFAULT_CLOTHS = Object.fromEntries(CLOTHS.map((c) => [c.id, c.text])) as Record<ClothColor, string>;
export const EMPTY_ONSITE: OnSite = { services: [], supplies: [], cloths: DEFAULT_CLOTHS };

/** Übliche Mittel zum Antippen. Dosierung steht immer auf der Flasche. */
export const SUPPLY_TEMPLATES: Omit<Supply, "id">[] = [
  { name: "Allzweckreiniger", use: "Tische, Türen, abwaschbare Flächen", how: ["Nach Angabe auf der Flasche in kaltes Wasser geben", "Mit feuchtem Tuch wischen", "Nachtrocknen, wenn Streifen bleiben"], ph: "neutral", cloth: "blau" },
  { name: "Sanitärreiniger", use: "Waschbecken, Dusche, Armaturen gegen Kalk", how: ["Aufsprühen oder mit dem Tuch auftragen", "Kurz einwirken lassen", "Mit klarem Wasser gut nachspülen"], ph: "sauer", cloth: "gelb", caution: "Nicht auf Marmor. Nie mit Chlorreiniger mischen." },
  { name: "WC-Reiniger", use: "Nur die Toilette von innen", how: ["Unter den Rand geben", "Einwirken lassen, so lange es auf der Flasche steht", "Bürsten und spülen"], ph: "sauer", cloth: "rot", caution: "Handschuhe tragen. Nie mit Chlorreiniger mischen." },
  { name: "Glasreiniger", use: "Spiegel, Glastüren, Bildschirmrahmen", how: ["Auf das Tuch sprühen, nicht auf das Glas", "In Bahnen wischen", "Mit trockenem Tuch polieren"], ph: "neutral", cloth: "blau" },
  { name: "Fettlöser", use: "Küche: Herd, Abzug, Fliesen", how: ["Dünn auftragen", "Einwirken lassen, nicht antrocknen", "Mit klarem Wasser abwischen"], ph: "alkalisch", cloth: "gruen", caution: "Nicht auf Aluminium. Handschuhe tragen." },
  { name: "Flächendesinfektion", use: "Griffe, Liegen, Arbeitsflächen nach Hygieneplan", how: ["Erst reinigen, dann desinfizieren", "Fläche ganz benetzen", "Einwirkzeit abwarten, nicht trocken wischen"], cloth: "gruen", caution: "Gut lüften und nicht auf heiße Flächen sprühen." },
  { name: "Bodenreiniger", use: "PVC, Fliesen, Laminat", how: ["Ins kalte Wischwasser dosieren", "Nebelfeucht wischen, rückwärts zur Tür", "Wasser wechseln, sobald es trüb ist"], ph: "neutral" },
  { name: "Grundreiniger", use: "Alte Pflegeschichten auf Hartböden", how: ["Nur auf Anweisung der Leitung", "Auftragen und einwirken lassen", "Mit der Einscheibe schrubben und absaugen", "Zweimal klar nachwischen"], ph: "alkalisch", caution: "Sehr rutschig. Boden sperren, Handschuhe und feste Schuhe tragen." },
  { name: "Edelstahlpflege", use: "Aufzug, Spüle, Griffe", how: ["Wenig auf ein trockenes Tuch geben", "In Richtung des Schliffs wischen", "Nachpolieren"], cloth: "blau" },
];
