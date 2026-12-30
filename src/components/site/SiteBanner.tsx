"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Abschluss der Startseite (Stefan, 21.12.2026): echtes Foto, links der Satz und zwei Tasten.
 * Dazu einmal für die ganze Seite: Abschnitte blenden beim Scrollen gestaffelt ein.
 */
const RV = ".hbn-stage, .sdt-in, .kq4-k, .hxg, .vg-tab, .kr-box, .av2-kopf, .av2-gross, .av2-sp, .bt-kopf, .bt-box, .nz-h, .nz-tabs, .nz-in, .bn";

export default function SiteBanner() {
  const { t } = useT();
  // Ab und zu das Bild am Laptop statt des Teams (Stefan, 22.12.2026): etwa jeder dritte Aufruf.
  const [bild, setBild] = useState("/photos/team-buero-neu.webp");
  useEffect(() => { const z = Math.random(); if (z < 0.3) setBild("/photos/laptop-terrasse.webp"); else if (z < 0.55) setBild("/photos/team-handy.webp"); }, []);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const els = Array.from(document.querySelectorAll<HTMLElement>(RV));
    const io = new IntersectionObserver((es) => {
      const neu = es.filter((e) => e.isIntersecting).map((e) => e.target as HTMLElement).sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
      neu.forEach((el, n) => { el.style.transitionDelay = `${n * 80}ms`; el.classList.add("rv-in"); io.unobserve(el); });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    // Was beim Laden schon im Bild steht, bleibt stehen (Stefan, 23.12.2026): sonst verschwindet es kurz und gleitet
    // dann erst ein. Das war am Handy der Wackler auf der Startseite. Eingeblendet wird nur, was noch darunter liegt.
    const vh = window.innerHeight;
    els.forEach((el) => {
      if (el.getBoundingClientRect().top < vh * 0.92) { el.classList.add("rv-in"); return; }
      el.classList.add("rv"); io.observe(el);
    });
    return () => io.disconnect();
  }, []);
  return (
    <section className="bn" aria-label={t("site.bn.h")}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={bild} alt="" loading="lazy" draggable={false} />
      <div className="bn-tx">
        <h2>{t("site.bn.h")}</h2>
        <p>{t("site.bn.p")}</p>
        <div className="bn-act">
          <Link prefetch={false} href="/register" className="bn-a">{t("site.bn.a")}</Link>
          <Link prefetch={false} href="/konnektoren" className="bn-b">{t("site.finale.agent")}</Link>
        </div>
      </div>
    </section>
  );
}
