"use client";

import { useT } from "@/lib/i18n/client";
import { TARIFE, preisLabelFuer, type TarifId } from "@/lib/tarif";

/**
 * Dein Tarif im Profilmenü (Stefan, 15.12.2026): eine Karte in der Farbe des
 * Tarifs. Free ruhig, Plus golden, Ultra blau, wie das Zeichen im Kopf
 * (.sb-tarif). Farben in styles/day.css unter .plan-card.
 */
export default function PlanCard({ tarif, seit, firma = false, onClick }: { tarif: TarifId; seit?: string; /** Läuft über die Firma: kein Preis, klar gekennzeichnet. */ firma?: boolean; onClick: () => void }) {
  const { t, locale } = useT();
  const label = preisLabelFuer(tarif, { tarif });
  const cut = label.indexOf("€");
  const price = cut > 0 ? label.slice(0, cut + 1) : label;
  const unit = cut > 0 ? label.slice(cut + 1).trim() : "";
  const since = seit
    ? t("nav.planSince", { date: new Date(seit).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }) })
    : t("nav.planOn");
  return (
    <button type="button" onClick={onClick} className={`plan-card is-${tarif}`} aria-label={`Stundello ${TARIFE[tarif].name}. ${t("nav.seePrices")}`}>
      <span className="plan-name">
        Stundello <b>{TARIFE[tarif].name}</b>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5.5l6.5 6.5L9 18.5" /></svg>
      </span>
      {firma ? <span className="plan-firm">{t("mine.viaFirm")}</span> : <span className="plan-price">{price}</span>}
      {!firma && unit && <span className="plan-unit">{unit}</span>}
      <span className="plan-foot">{tarif === "free" ? t("nav.planUpsell") : since}</span>
    </button>
  );
}
