"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n/client";

/**
 * Kompakte Abschnitte im neuen, ruhigen Stil (Stefan, 16.12.2026): ersetzt die alten sechs Bänder
 * (Konnektoren, Sicher, Marktplatz, Umzug, alter Preis, Demo) durch zwei Abschnitte:
 *  Nur noch "Wachsen und Wechseln". Konnektoren und "Sicher" stehen im Aven-Slider davor.
 * Alle Texte stammen aus vorhandenen Schlüsseln.
 */
export default function SiteKompakt() {
  const { t } = useT();
  return (
    <>
      <section className="kp kp-zwei" aria-label={t("site.mp.h")}>
        <div className="kp-in kp-duo">
          <div className="kp-card">
            <h3>{t("site.mp.h")}</h3>
            <Link href="/marktplatz" prefetch className="kp-btn">{t("site.mp.more")}</Link>
          </div>
          <div className="kp-card">
            <h3>{t("site.uz.h2a")} <span>{t("site.uz.h2b")}</span></h3>
            <Link href="/wechsel" prefetch className="kp-btn">{t("site.uz.btn")}</Link>
          </div>
        </div>
      </section>
    </>
  );
}
