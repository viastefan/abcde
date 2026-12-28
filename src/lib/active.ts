/**
 * Abfragen nur, solange jemand da ist (28.12.2026, Speicher-Kosten).
 *
 * Gemessen: Ein offenes, unbenutztes Fenster der Leitung löste rund 111.000 Speicher-Zugriffe je Stunde aus,
 * etwa 8 Cent. Ab jetzt ruhen die Takte, wenn das Fenster verdeckt ist oder 5 Minuten niemand etwas angefasst
 * hat. Beim ersten Tippen, Scrollen oder Bewegen kommt sofort ein frischer Stand (Ereignis `schifta:awake`,
 * AppShell lädt darauf neu). NICHT für den Live-Standort einer laufenden Schicht: der läuft weiter.
 */
const REST_MS = 5 * 60_000;
let last = 0;
let wired = false;

function touch() {
  const now = Date.now();
  const slept = now - last > REST_MS;
  last = now;
  if (slept) window.dispatchEvent(new Event("schifta:awake"));
}

function wire() {
  if (wired || typeof window === "undefined") return;
  wired = true;
  last = Date.now();
  for (const n of ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll", "focus"]) window.addEventListener(n, touch, { passive: true, capture: true });
}

/** Ist gerade jemand da? */
export function someoneHere(): boolean {
  wire();
  return document.visibilityState !== "hidden" && Date.now() - last <= REST_MS;
}

/** Wie setInterval, ruht aber ohne Zuschauer. Aufräumen wie gewohnt mit clearInterval. */
export function everyActive(fn: () => void, ms: number): number {
  wire();
  return window.setInterval(() => { if (someoneHere()) fn(); }, ms);
}
