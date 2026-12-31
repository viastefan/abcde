"use client";

import Link from "next/link";
import BrandLogo from "@/components/BrandLogo";
import Kugel from "@/components/neu/Kugel";
import { useT } from "@/lib/i18n/client";
import { useInView } from "./useInView";

/**
 * KI-Seite (Stefan, 22.12.2026): vier Karten mit weichen Verlaufsflächen und das Wabenraster der Konnektoren.
 * Aussagen wie auf /datenschutz und der Startseite.
 */
const WABEN = ["claude", "openai", "gemini", "meta", "cursor", "mcp"] as const;

export default function KiKarten() {
  const { t } = useT();
  const { ref, visible } = useInView<HTMLDivElement>(0.05);
  return (
    <section className="kq4" aria-label={t("site.kq.h2")}>
      <h2 className="kq4-h">{t("site.kq.h2")}</h2>
      <div ref={ref} className={`kq4-grid${visible ? " is-an" : ""}`}>
        {[1, 2, 3, 4].map((n) => (
          <article key={n} className={`kq4-k kq4-${n}`}>
            <div className="kq4-f" aria-hidden>
              {n === 1 && <span className="kq4-pille"><Kugel size={20} tone="blau" /><b className="kq4-tipp">{t("site.kq.1x")}</b></span>}
              {n === 2 && <span className="kq4-ja"><em><b>{t("site.av2.s3.ja")}</b><svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3.2 3.2L13 4.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" pathLength={1} /></svg></em><em>{t("site.av2.s3.nein")}</em></span>}
              {n === 3 && <span className="kq4-schalter"><i /></span>}
              {n === 4 && <span className="kq4-zeilen">
                <i><u /></i><i><u /></i>
                <i><u /><svg width="14" height="14" viewBox="0 0 14 14" fill="none"><rect x="2.5" y="6" width="9" height="6" rx="1.6" stroke="currentColor" strokeWidth="1.4" /><path d="M4.6 6V4.4a2.4 2.4 0 0 1 4.8 0V6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg></i>
              </span>}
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
          <Link prefetch={false} href="/konnektoren">{t("site.kq.wl")}<svg width="6" height="10" viewBox="0 0 6 10" fill="none" aria-hidden><path d="M1 1l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></Link>
        </div>
        <div className="hxg-waben" aria-hidden>
          {WABEN.map((id, i) => (<span key={id} className={`hxg-w hxg-w${i}`}><BrandLogo id={id} size={26} /></span>))}
          <span className="hxg-w hxg-mitte"><i /></span>
        </div>
      </div>
    </section>
  );
}
