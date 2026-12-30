"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n/client";

/**
 * Bisher gegen Stundello (Stefan, 22.12.2026): drei typische Schwachstellen von Zettel, Tabelle und Chatgruppe,
 * daneben, wie Stundello sie löst. Keine Aussagen über einzelne Anbieter.
 */
const Kreuz = () => (<svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M3 3l6 6M9 3l-6 6" /></svg>);
const Haken = () => (<svg viewBox="0 0 12 12" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>);

export default function SiteVergleich() {
  const { t } = useT();
  return (
    <section className="vg" aria-label={t("site.vg.h2")}>
      <h2 className="vg-h">{t("site.vg.h2")}</h2>
      <div className="vg-tab">
        <div className="vg-kopf"><span>{t("site.vg.alt")}</span><span><i className="vg-s" aria-hidden />{t("site.vg.neu")}</span></div>
        {[1, 2, 3].map((n) => (
          <div key={n} className="vg-z">
            <p className="vg-a"><i><Kreuz /></i>{t(`site.vg.${n}a`)}</p>
            <p className="vg-b"><i><Haken /></i>{t(`site.vg.${n}b`)}</p>
          </div>
        ))}
      </div>
      <p className="vg-mehr"><Link prefetch={false} href="/vergleich">{t("site.vg.l")}<svg width="6" height="10" viewBox="0 0 6 10" fill="none" aria-hidden><path d="M1 1l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></Link></p>
    </section>
  );
}
