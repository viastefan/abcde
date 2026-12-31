"use client";

import Link from "next/link";
import FensterLeiste from "./FensterLeiste";
import { useEffect, useRef } from "react";
import { MARKT_WEBSITE } from "@/lib/market-switch";
import { useT } from "@/lib/i18n/client";

/**
 * Funktionen neu (Stefan, 26.12.2026, 18:52: „komplettes Update, viel moderner"): oben die Überschrift mit einem Fächer aus
 * echten App-Bildschirmen, darunter jede Funktion als eigene große Bühne. Die Bühnen kleben (position: sticky) und
 * schieben sich beim Scrollen übereinander; das macht der Browser selbst, am Handy läuft es also mit dem Finger.
 * Die Wörter unter der Überschrift springen direkt zur Bühne. Farben je Bühne in seiten.css (--g Grund, --t Schrift).
 */
const ITEMS = ["plan", "zeiten", "objekte", "kontrolle", "team", "geraete", "wissen", "vertraege", "rechnungen", ...(MARKT_WEBSITE ? (["markt"] as const) : [])] as const;
const FAECHER = ["objekte", "zeiten", "plan", "team", "geraete"] as const;

export default function FunktionenShow() {
  const { t } = useT();
  const stapel = useRef<HTMLDivElement>(null);

  // --a: wie weit die nächste Bühne diese hier schon verdeckt. Bild und Schrift weichen dann leicht zurück.
  useEffect(() => {
    const el = stapel.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const k = Array.from(el.children) as HTMLElement[];
    let raf = 0;
    const mess = () => {
      raf = 0;
      const tops = k.map((x) => x.getBoundingClientRect().top), h = k[0].offsetHeight;
      k.forEach((x, i) => {
        x.style.setProperty("--e", Math.max(0, Math.min(1, 1 - (tops[i] - tops[0]) / h)).toFixed(3));
        x.style.setProperty("--a", i < k.length - 1 ? Math.max(0, Math.min(1, 1 - (tops[i + 1] - tops[i]) / h)).toFixed(3) : "0");
      });
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(mess); };
    mess();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); if (raf) cancelAnimationFrame(raf); };
  }, []);

  // Klebende Bühnen melden im DOM ihre geklebte Lage; das Ziel wird darum aus Reihenfolge und Höhe gerechnet.
  const springe = (i: number) => {
    const el = stapel.current;
    if (!el) return;
    const k = el.children[0] as HTMLElement, schritt = k.offsetHeight + parseFloat(getComputedStyle(k).marginBottom || "0");
    window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - parseFloat(getComputedStyle(k).top || "0") + i * schritt, behavior: "smooth" });
  };

  const h = t("site.fs.h"), cut = h.lastIndexOf(" ");
  return (
    <>
      <section className="fk-hero">
        <h1>{cut < 0 ? h : <>{h.slice(0, cut)} <span className="fk-wort">{/* eslint-disable-next-line @next/next/no-img-element */}<img src="/icons/icon-192.png?v=101" alt="" draggable={false} />{h.slice(cut + 1)}</span></>} <span>{t("site.fs.p")}</span></h1>
        <nav className="fk-sprung" aria-label={t("site.nav.funktionen")}>
          {ITEMS.map((x, i) => <button key={x} type="button" onClick={() => springe(i)}>{t(`site.fs.${x}`)}</button>)}
        </nav>
        <div className="fk-faecher" aria-hidden>
          {FAECHER.map((x, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <span key={x} style={{ ["--i" as string]: i - 2 }}><img src={`/media/funktionen/${x}-h.jpg?v=11`} alt="" width={780} height={1520} draggable={false} /></span>
          ))}
        </div>
      </section>

      <div className="fk-stapel" ref={stapel}>
        {ITEMS.map((x, i) => (
          <section key={x} className={`fk-b fk-${i % 5}`} aria-label={t(`site.fs.${x}`)}>
            <div className="fk-tx">
              <h2>{t(`site.fs.${x}`)}</h2>
              <p>{t(`site.fs.${x}.p`)}</p>
              <Link prefetch={false} href="/demo-start?as=free" className="fk-t">{t("site.mp.try")}</Link>
            </div>
            <div className="fk-bild fe">
              <FensterLeiste titel={t(`site.fs.${x}`)} />
              <picture>
              <source media="(max-width: 860px)" srcSet={`/media/funktionen/${x}-h.jpg?v=11`} width={780} height={1520} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/media/funktionen/${x}.jpg?v=11`} alt={t(`site.fs.${x}.p`)} width={1600} height={1000} loading={i < 1 ? "eager" : "lazy"} draggable={false} />
            </picture>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
