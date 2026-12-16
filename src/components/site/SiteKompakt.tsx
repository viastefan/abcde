"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n/client";
import BrandLogo, { type BrandId } from "@/components/BrandLogo";

/**
 * Kompakte Abschnitte im neuen, ruhigen Stil (Stefan, 16.12.2026): ersetzt die alten sechs Bänder
 * (Konnektoren, Sicher, Marktplatz, Umzug, alter Preis, Demo) durch zwei Abschnitte:
 *  1) Verbinden und Sicher  2) Wachsen und Wechseln. Der dritte Abschnitt ist die Aven-KI davor.
 * Alle Texte stammen aus vorhandenen Schlüsseln.
 */
const KI: { id: BrandId; name: string }[] = [
  { id: "claude", name: "Claude" },
  { id: "openai", name: "ChatGPT" },
  { id: "meta", name: "Muse" },
  { id: "cursor", name: "Cursor" },
  { id: "gemini", name: "Gemini" },
];

export default function SiteKompakt() {
  const { t } = useT();
  return (
    <>
      <section className="kp" aria-label={t("site.sec.h")}>
        <div className="kp-in">
          <h2 className="kp-h">{t("site.connectors.h2")} <span>{t("site.sec.h")}</span></h2>
          <p className="kp-p">{t("site.sec.lead")}</p>
          <ul className="kp-logos">
            {KI.map((k) => (
              <li key={k.id}><BrandLogo id={k.id} size={22} label={k.name} /><span>{k.name}</span></li>
            ))}
          </ul>
          <ul className="kp-grid">
            {[1, 2, 3, 4].map((n) => (
              <li key={n}><b>{t(`site.sec.c${n}.h`)}</b><span>{t(`site.sec.c${n}.p`)}</span></li>
            ))}
          </ul>
          <div className="kp-links">
            <Link href="/konnektoren" prefetch className="site-arrow-link">{t("site.ki.more")} <span aria-hidden>→</span></Link>
          </div>
        </div>
      </section>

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
