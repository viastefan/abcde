/** Wer hinter Stundello steht. Bilder: je ein quadratischer Ausschnitt (440 px), der Kopf genau in der Mitte und bei beiden gleich groß, gut die halbe Höhe. Nie groß zeigen (Stefan, 31.12.2026: „niemals so groß und jeden einzeln"). */
export const TEAM = {
  stefan: { vor: "Stefan", nach: "Dirnberger", bild: "/images/gesicht-stefan.webp" },
  ramon: { vor: "Ramon", nach: "Dehner", bild: "/images/gesicht-ramon.webp" },
} as const;
export type Wer = keyof typeof TEAM;
export const LEUTE = Object.keys(TEAM) as Wer[];
