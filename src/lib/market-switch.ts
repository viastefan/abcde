/**
 * Notschalter für den Marktplatz (28.12.2026): Er ist an. NEXT_PUBLIC_MARKTPLATZ=aus beim Bauen schaltet ihn überall ab,
 * auf Website, Web, iPhone und Android. Die Apps lesen den Stand aus GET /api/company (`market`).
 */
export const MARKET_ON = process.env.NEXT_PUBLIC_MARKTPLATZ !== "aus";

/**
 * Nur die öffentliche Website (Stefan, 31.12.2026: „Marktplatz speichern, aber erstmal rausnehmen“): Menü, Fuß, Seite /marktplatz, Anleitung und Erwähnungen sind weg, der Code bleibt.
 * Die App ist davon nicht betroffen. Zurückholen: hier `false` durch `true` ersetzen.
 */
const AUF_WEBSITE: boolean = false;
export const MARKT_WEBSITE = MARKET_ON && AUF_WEBSITE;
