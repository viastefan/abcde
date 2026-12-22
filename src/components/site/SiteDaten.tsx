"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n/client";

/** Startseite (Stefan, 22.12.2026): Daten offen gelegt, drei Punkte und der Weg zur Übersicht. Aussagen wie auf /datenschutz. */
export default function SiteDaten() {
  const { t } = useT();
  return (
    <section className="sdt" aria-label={t("site.sdt.h2")}>
      <div className="sdt-in">
        <div className="sdt-tx">
          <h2>{t("site.sdt.h2")}</h2>
          <p>{t("site.sdt.p")}</p>
          <Link href="/daten" className="sdt-l">{t("site.sdt.l")}<svg width="6" height="10" viewBox="0 0 6 10" fill="none" aria-hidden><path d="M1 1l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></Link>
        </div>
        <ul className="sdt-li">
          {[1, 2, 3].map((n) => (
            <li key={n}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <i><img src={`/icons3d/${["objekte", "dokumente", "zauber"][n - 1]}.png`} alt="" width={28} height={28} loading="lazy" /></i>
              <span><b>{t(`site.sdt.${n}t`)}</b><em>{t(`site.sdt.${n}p`)}</em></span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
