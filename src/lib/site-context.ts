/**
 * Projekt-Kontext der App (Stefan, 11.12.2026, 20:26/20:27 Uhr):
 * Die Kopfzeile zeigt Avatar + Unternehmen; per Tipp wechselt man das
 * aktive Projekt (Objekt). AUTO-SWITCH: Beginnt ein Einsatz in einem
 * anderen Projekt, wechselt die Anzeige automatisch dorthin —
 * manuelles Wechseln ist jederzeit möglich und gilt, bis der nächste
 * Einsatz in einem anderen Projekt startet. Rein lokale UI-Präferenz
 * (localStorage), firmen-/gerätespezifisch, kein Server-Zustand.
 */
export const SITE_EVENT = "schifta:site-change";
const SITE_KEY = "schifta-active-site";
const AUTO_KEY = "schifta-auto-switch";

export function getActiveSite(): string {
  try {
    return window.localStorage.getItem(SITE_KEY) || "";
  } catch {
    return "";
  }
}

export function setActiveSite(name: string) {
  try {
    if (name) window.localStorage.setItem(SITE_KEY, name);
    else window.localStorage.removeItem(SITE_KEY);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(SITE_EVENT, { detail: name }));
}

export function getAutoSwitch(): boolean {
  try {
    return window.localStorage.getItem(AUTO_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setAutoSwitch(on: boolean) {
  try {
    window.localStorage.setItem(AUTO_KEY, on ? "on" : "off");
  } catch {
    /* ignore */
  }
}
