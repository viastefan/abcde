"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import TeamKugel from "./TeamKugel";
import Iris from "./Iris";
import EinzugsButton from "./EinzugsButton";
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
            <TeamKugel bilder={ORTE} ziehen luecke mitte={
              <span className="welt-iris" aria-hidden>
                <span className="welt-iris-core"><Iris state="generating" tone="farben" size={100} /></span>
              </span>
            } />
          </div>
          <div className="welt-text">
            <p className="welt-big">
              {t("site.welt.l1")}{" "}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/favicon-site.svg" alt="Schifta" className="welt-logo-schifta" width={28} height={28} />{" "}
              {[["/connectors/claude-glyph.png", "Claude", true], ["/connectors/chatgpt.svg", "ChatGPT", false], ["/connectors/meta.svg", "Muse", false], ["/connectors/gemini.svg", "Gemini", false]].map(([src, alt, cl]) => (
                <span key={alt as string} className={`welt-logo ${cl ? "is-claude" : alt === "ChatGPT" ? "is-gpt" : alt === "Gemini" ? "is-gemini" : "is-meta"}`} role="img" aria-label={alt as string} style={{ WebkitMaskImage: `url(${src})`, maskImage: `url(${src})` }} />
              ))}{" "}
              {t("site.welt.l2")}
            </p>
            <div className="welt-acts">
              <Link href="/konnektoren" className="welt-link">{t("site.welt.link")} <span aria-hidden>›</span></Link>
              <EinzugsButton />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
