"use client";

import Iris from "@/components/Iris";
import NelloSeide from "@/components/neu/NelloSeide";
import { useT } from "@/lib/i18n/client";

/**
 * Nello unten rechts (Stefan, 30.12.2026): nur am Rechner ab 1024 px, frei schwebend, ein Klick öffnet den Website-Chat.
 * Steht in SiteChat und verschwindet, solange der Chat offen ist. Regeln in styles/site-ganz.css (.sg-nello).
 */
export default function NelloEcke({ onClick, neu = false }: { onClick: () => void; neu?: boolean }) {
  const { t } = useT();
  return (
    <button type="button" className="sg-nello" onClick={onClick} aria-label={t("site.chat.open")} aria-haspopup="dialog">
      {neu ? <NelloSeide size={84} /> : <Iris size={68} />}
    </button>
  );
}
