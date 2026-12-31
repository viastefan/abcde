/**
 * Abfragen nur, solange jemand da ist, und nie öfter als nötig (28.12.2026 Speicher-Kosten, 30.12.2026 CDN-Anfragen).
 *
 * Stefan, 30.12.2026: 13 Millionen Anfragen im Monat bei Vercel, 85 € Nachzahlung. Gemessen am 30.12.: ein offenes,
 * unbenutztes Fenster der Leitung stellte 28 Anfragen je Minute (1.700 je Stunde, 41.000 am Tag), weil sechzehn
 * Ansichten alle 20 bis 45 Sekunden einzeln nachfragten. Regeln ab jetzt, für JEDEN wiederkehrenden Abruf:
 *  - Immer `everyActive`, nie `setInterval` mit `fetch`.
 *  - Normale Abrufe laufen höchstens alle 90 Sekunden und ruhen, sobald 60 Sekunden niemand etwas angefasst hat
 *    oder das Fenster verdeckt ist. Beim ersten Tippen, Scrollen oder Bewegen kommt sofort ein frischer Stand
 *    (Ereignis `schifta:awake`, AppShell lädt darauf neu und gibt `schifta:live-tick` weiter).
 *  - `live` nur für Ansichten, deren Zweck das Zusehen ist (Team live, offener Chat, wartende Freigabe): die laufen
 *    im eigenen Takt und ruhen erst nach 5 Minuten ohne Berührung.
 *  - Eigene Aktionen laden sofort nach, dafür braucht es keinen Takt.
 * NICHT für den Live-Standort einer laufenden Schicht: der läuft weiter.
 * Nachmessen: `node scripts/anfragen-messen.mjs` (zählt die Anfragen eines offenen Fensters).
 */
const REST_MS = 60_000;
const REST_LIVE_MS = 5 * 60_000;
export const MIN_TAKT_MS = 90_000;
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

/** Ist gerade jemand da? `live`: Ansichten zum Zusehen warten länger, bis sie ruhen. */
export function someoneHere(live = false): boolean {
  wire();
  return document.visibilityState !== "hidden" && Date.now() - last <= (live ? REST_LIVE_MS : REST_MS);
}

/** Wie setInterval, ruht aber ohne Zuschauer und läuft höchstens alle 90 Sekunden. Aufräumen wie gewohnt mit clearInterval. */
export function everyActive(fn: () => void, ms: number, live = false): number {
  wire();
  return window.setInterval(() => { if (someoneHere(live)) fn(); }, live ? ms : Math.max(ms, MIN_TAKT_MS));
}
