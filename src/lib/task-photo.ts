import type { Task } from "./types";

/**
 * Foto-Pflicht (Stefan, 26.12.2026, 22:48): verlangt die Leitung ein Foto, lässt sich die Aufgabe erst mit einem abgeben. Soll-Bilder der
 * Leitung zählen nicht, und nach einer Rückgabe zählt nur, was danach aufgenommen wurde. Gleich in den Apps: `Task.photoMissing`.
 */
export const proofPhotos = (t: Pick<Task, "areas" | "review">) => {
  const since = t.review?.state === "zurueck" ? t.review.at : "";
  return (t.areas || []).flatMap((a) => a.photos || []).filter((p) => p.kind !== "soll" && p.at > since);
};
export const photoMissing = (t: Pick<Task, "areas" | "review" | "needsPhoto">) => Boolean(t.needsPhoto) && !proofPhotos(t).length;
