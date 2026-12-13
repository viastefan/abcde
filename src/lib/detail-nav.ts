import { useEffect, useRef } from "react";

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

/**
 * Detail-Ebene im App-Verlauf (Stefan, 13.12.2026 — keine Zurück-Knöpfe
 * auf Seiten): Eine Ansicht mit offenem Detail meldet beim Öffnen einen
 * Schritt an („schifta:nav-detail"). Der Desktop-Zurück-Knopf in der
 * Seitenleiste schließt es per „schifta:nav-back", ein Tipp auf den
 * Menüpunkt in der Seitenleiste per „schifta:nav-reset".
 */

export function useDetailLevel(open: boolean, close: () => void) {
  const openRef = useRef(open);
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (open && !openRef.current) window.dispatchEvent(new Event("schifta:nav-detail"));
    openRef.current = open;
  }, [open]);
  useEffect(() => {
    const onBack = (e: Event) => {
      const d = (e as CustomEvent<{ handled: boolean }>).detail;
      if (!d || d.handled || !openRef.current) return;
      d.handled = true;
      closeRef.current();
    };
    const onReset = () => {
      if (openRef.current) closeRef.current();
    };
    window.addEventListener("schifta:nav-back", onBack);
    window.addEventListener("schifta:nav-reset", onReset);
    return () => {
      window.removeEventListener("schifta:nav-back", onBack);
      window.removeEventListener("schifta:nav-reset", onReset);
    };
  }, []);
}
