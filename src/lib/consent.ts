/**
 * Cookie-/Consent-Logik der Website (11.12.2026, Muster: Praxio-Banner,
 * aber mit echter Wirkung statt nur Anzeige):
 *
 * - Die Auswahl liegt im localStorage (`schifta-consent`) — versioniert,
 *   mit Zeitstempel. Kein Consent-Cookie nötig.
 * - Einzige optionale Messung der Website: Vercel Web Analytics
 *   (cookiefreie, anonyme Besucher-Messung). Sie wird AUSSCHLIESSLICH
 *   nach Zustimmung („Alle akzeptieren") geladen — vorher und bei
 *   Ablehnung läuft sie nicht (ConsentAnalytics hört auf Änderungen).
 * - Alles andere ist Betriebs-Notwendiges: Session-Cookie der App,
 *   Offline-Schlange und Herkunfts-Erfassung nur im Arbeitsspeicher
 *   (lib/source.ts) — dafür ist keine Zustimmung nötig und es wird
 *   auch keine behauptet.
 * - Widerruf: Der Fuß-Link „Cookie-Einstellungen" feuert
 *   `schifta:consent-open` — der Banner öffnet erneut, die neue Wahl
 *   ersetzt die alte sofort (Analytics-Komponente reagiert live).
 */
export type ConsentState = {
  v: 1;
  /** Anonyme Statistik (Vercel Web Analytics, cookiefrei) erlaubt? */
  statistics: boolean;
  at: string;
};

export const CONSENT_KEY = "schifta-consent";
export const CONSENT_CHANGED_EVENT = "schifta:consent-changed";
export const CONSENT_OPEN_EVENT = "schifta:consent-open";

export function readConsent(): ConsentState | null {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ConsentState;
    if (parsed?.v !== 1 || typeof parsed.statistics !== "boolean") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeConsent(statistics: boolean): ConsentState {
  const state: ConsentState = { v: 1, statistics, at: new Date().toISOString() };
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify(state));
  } catch {
    /* Speicher nicht verfügbar (Privatmodus) — die Wahl gilt für diese Sitzung über das Event. */
  }
  window.dispatchEvent(new CustomEvent<ConsentState>(CONSENT_CHANGED_EVENT, { detail: state }));
  return state;
}

/** Fuß-Link: Banner erneut öffnen (Widerruf / Auswahl ändern). */
export function openConsentBanner() {
  window.dispatchEvent(new Event(CONSENT_OPEN_EVENT));
}
