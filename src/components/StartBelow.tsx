"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import TeamKugel from "./TeamKugel";
import Iris from "./Iris";
import HeroDownload from "./HeroDownload";
import { useT } from "@/lib/i18n/client";

/** Startseite 2: links Überschrift und darunter das Foto-Karussell, rechts der Text mit den KI-Logos. */
const ORTE = [
  "praxis-raum-1", "schule-raum-1", "objekt-bad", "gastro-kueche", "restaurant-reinigung-1", "restaurant-reinigung-2",
  "hotel-reinigung-2", "kueche-reinigung-1", "boden-reinigung-1", "boden-reinigung-2", "boden-saugen-1", "fenster-reinigung-1",
  "glas-reinigung-1", "glas-reinigung-2", "detail-haende-1", "reinigungswagen-1", "sanitaer-reinigung-1", "sanitaer-detail-1",
  "team-einsatz-1", "team-einsatz-2", "team-einsatz-fenster", "reinigung-einsatz", "hotel-reinigung-1", "material-1",
].map((n) => `/photos/${n}.jpg`);

export default function StartBelow() {
  const { t } = useT();
  const ref = useRef<HTMLElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setOn(true), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <section ref={ref} className={`welt s2b ${on ? "is-in" : ""}`}>
      <div className="s2b-grid">
        <div className="s2b-left">
          <h1 className="s2b-h">{t("site.hero.line1")} {t("site.hero.line2")}</h1>
          <p className="s2b-sub">{t("site.hero.line3")}</p>
          <div className="s2b-btns">
            <Link prefetch={false} href="/demo-start" className="s2b-btn is-main">{t("site.hero.try")}</Link>
            <HeroDownload className="s2b-btn" />
          </div>
          <div className="welt-kugel s2b-kugel">
            <TeamKugel bilder={ORTE} ziehen />
            <span className="welt-iris" aria-hidden>
              <span className="welt-iris-ring" />
              <span className="welt-iris-disc" />
              <span className="welt-iris-core"><Iris state={on ? "generating" : "idle"} tone="farben" size={118} /></span>
            </span>
          </div>
        </div>
        <div className="welt-text s2b-right">
          <p className="welt-big">
            {t("site.welt.l1")}{" "}
            {[["/connectors/claude-glyph.png", "Claude", true], ["/connectors/chatgpt.svg", "ChatGPT", false], ["/connectors/meta.svg", "Meta", false]].map(([src, alt, cl]) => (
              <span key={alt as string} className={`welt-logo ${cl ? "is-claude" : alt === "ChatGPT" ? "is-gpt" : "is-meta"}`} role="img" aria-label={alt as string} style={{ WebkitMaskImage: `url(${src})`, maskImage: `url(${src})` }} />
            ))}{" "}
            {t("site.welt.l2")}
          </p>
          <Link prefetch={false} href="/konnektoren" className="welt-link">{t("site.welt.link")} <span aria-hidden>›</span></Link>
        </div>
      </div>
    </section>
  );
}
