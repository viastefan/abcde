"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import TeamKugel from "./TeamKugel";
import { useT } from "@/lib/i18n/client";

/**
 * Dunkle Bühne unter dem Hero (Stefan, 15.12.2026, 20:55 Uhr): beim Scrollen
 * wird der Hintergrund zu einem dunklen Verlauf, ein Kreis aus Fotos der
 * Menschen aus der Reinigung baut sich auf, rechts daneben steht der Satz mit
 * den echten Konnektoren (Claude, ChatGPT, Muse per MCP). Symbolbilder
 * (Pexels/Unsplash, siehe public/photos/README.md), keine Kunden.
 */
const ORTE = [
  "praxis-raum-1", "schule-raum-1", "objekt-bad", "gastro-kueche", "restaurant-reinigung-1", "restaurant-reinigung-2",
  "hotel-reinigung-2", "kueche-reinigung-1", "boden-reinigung-1", "boden-reinigung-2", "boden-saugen-1", "fenster-reinigung-1",
  "glas-reinigung-1", "glas-reinigung-2", "reinigung-treppenhaus", "reinigungswagen-1", "sanitaer-reinigung-1", "sanitaer-detail-1",
  "team-einsatz-1", "team-einsatz-2", "team-einsatz-fenster", "reinigung-einsatz", "hotel-reinigung-1", "material-1",
].map((n) => `/photos/${n}.jpg`);

export default function HeroWelt() {
  const { t } = useT();
  const ref = useRef<HTMLElement>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setOn(true), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section ref={ref} className={`welt ${on ? "is-in" : ""}`} aria-label={t("site.menschen.h2a")}>
      <div className="welt-wrap">
        <h2 className="welt-h">
          {t("site.menschen.h2a")}
          <span className="welt-soft block">{t("site.menschen.h2b")}</span>
        </h2>
        <div className="welt-grid">
          <div className="welt-kugel">
            <TeamKugel bilder={ORTE} ziehen />
            <p className="kugel-hint">{t("site.kugel.hint")}</p>
            <p className="welt-sym">{t("site.menschen.symbol")}</p>
          </div>
          <div className="welt-text">
            <p className="welt-big">
              {t("site.welt.l1")}{" "}
              {/* eslint-disable @next/next/no-img-element */}
              <img className="welt-logo is-claude" src="/connectors/claude-glyph.png" alt="Claude" />{" "}
              <img className="welt-logo" src="/connectors/chatgpt.svg" alt="ChatGPT" />{" "}
              <img className="welt-logo" src="/connectors/meta.svg" alt="Meta" />
              {/* eslint-enable @next/next/no-img-element */}{" "}
              {t("site.welt.l2")}
            </p>
            <Link href="/konnektoren" className="welt-link">{t("site.welt.link")} <span aria-hidden>›</span></Link>
          </div>
        </div>
      </div>
    </section>
  );
}
