/**
 * Detail-Navigation (Stefan, 11.12.2026, 20:42 Uhr): Klickt man sich
 * irgendwo in eine Detail-Ansicht hinein, sitzt oben ANSTELLE des
 * Profilbilds ein ZURÜCK-BUTTON in der Kopfzeile. Views, die eine
 * Detail-Ebene öffnen (Einstellungs-Panels, Chat-Verlauf, …),
 * registrieren hier ihre Zurück-Aktion; die Kopfzeile (AppTopBar)
 * tauscht dann Avatar → Zurück. Beim Schließen wieder abmelden.
 */
export const DETAIL_BACK_EVENT = "schifta:detail-back";

type Handler = () => void;
let current: Handler | null = null;

export function setDetailBack(handler: Handler | null) {
  current = handler;
  window.dispatchEvent(new CustomEvent(DETAIL_BACK_EVENT, { detail: Boolean(handler) }));
}

export function getDetailBack(): Handler | null {
  return current;
}

export function hasDetailBack(): boolean {
  return current !== null;
}
