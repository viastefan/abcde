"use client";

import Link from "next/link";
import BrandLogo from "@/components/BrandLogo";
import Iris from "@/components/Iris";
import { useT } from "@/lib/i18n/client";

/**
 * KI-Seite (Stefan, 22.12.2026): vier Karten mit weichen Verlaufsflächen und das Wabenraster der Konnektoren.
 * Aussagen wie auf /datenschutz und der Startseite.
 */
const WABEN = ["claude", "openai", "gemini", "meta", "cursor", "mcp"] as const;

export default function KiKarten() {
  const { t } = useT();
  return (
    <section className="kq4" aria-label={t("site.kq.h2")}>
      <h2 className="kq4-h">{t("site.kq.h2")}</h2>
      <div className="kq4-grid">
        {[1, 2, 3, 4].map((n) => (
          <article key={n} className={`kq4-k kq4-${n}`}>
            <div className="kq4-f" aria-hidden>
              {n === 1 && <span className="kq4-pille"><Iris size={20} tone="blau" />{t("site.kq.1x")}</span>}
              {n === 2 && <span className="kq4-ja"><em>{t("site.av2.s3.ja")}</em><em>{t("site.av2.s3.nein")}</em></span>}
              {n === 3 && <span className="kq4-schalter"><i /></span>}
              {n === 4 && <span className="kq4-zeilen"><i /><i /><i /></span>}
            </div>
            <h3>{t(`site.kq.${n}t`)}</h3>
            <p>{t(`site.kq.${n}p`)}</p>
          </article>
        ))}
      </div>
      <div className="hxg">
        <div className="hxg-tx">
          <h3>{t("site.kq.wt")}</h3>
          <p>{t("site.kq.wp")}</p>
          <Link href="/konnektoren">{t("site.kq.wl")}<svg width="6" height="10" viewBox="0 0 6 10" fill="none" aria-hidden><path d="M1 1l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></Link>
        </div>
        <div className="hxg-waben" aria-hidden>
          {WABEN.map((id, i) => (<span key={id} className={`hxg-w hxg-w${i}`}><BrandLogo id={id} size={26} /></span>))}
          <span className="hxg-w hxg-mitte"><i /></span>
        </div>
      </div>
    </section>
  );
}
