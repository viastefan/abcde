/**
 * Notschalter für den Marktplatz (28.12.2026): Er ist an. NEXT_PUBLIC_MARKTPLATZ=aus beim Bauen schaltet ihn überall ab,
 * auf Website, Web, iPhone und Android. Die Apps lesen den Stand aus GET /api/company (`market`).
 */
export const MARKET_ON = process.env.NEXT_PUBLIC_MARKTPLATZ !== "aus";
