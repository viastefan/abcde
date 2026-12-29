/** Worte zu den Sternen, ohne Server-Teil: Seite am Schild, Web-App und Apps nutzen dieselben. Texte: `rt.*`. */
export const RATING_TAGS = ["frisch", "glanz", "ordentlich", "voll", "geruch", "staub", "muell", "vergessen"] as const;
export type RatingTag = (typeof RATING_TAGS)[number];
/** Die ersten vier passen zu Lob, die anderen zu Kritik. */
export const GOOD_TAGS = RATING_TAGS.slice(0, 4), BAD_TAGS = RATING_TAGS.slice(4);
