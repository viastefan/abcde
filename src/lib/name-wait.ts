/**
 * Der eigene Name lässt sich nur alle zwei Wochen ändern (Stefan, 31.12.2026, 11:14): auf Stundenzetteln und im Protokoll soll klar
 * bleiben, wer gemeint ist. Zehn Minuten nach einer Änderung darf man einen Tippfehler noch verbessern.
 */
export const NAME_WAIT_DAYS = 14;
export const NAME_FIX_MIN = 10;

/** Ab wann der Name wieder änderbar ist (ISO), oder null, wenn er es jetzt ist. */
export function nameOpensAt(changedAt: string | undefined, now = Date.now()): string | null {
  const at = changedAt ? new Date(changedAt).getTime() : NaN;
  if (!Number.isFinite(at) || now < at + NAME_FIX_MIN * 60_000) return null;
  const free = at + NAME_WAIT_DAYS * 86_400_000;
  return now >= free ? null : new Date(free).toISOString();
}
