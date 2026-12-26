"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Marktplatz als Film (Stefan, 26.12.2026): eine stehende Leinwand, fünf Szenen, die beim Scrollen
 * ineinander übergehen. Jede Szene hat ihren eigenen Hintergrund, ein großes Foto mit Menschen und
 * eine bewegte Grafik. Die Texte sind die bisherigen (site.mp.*); die vier Schritte des Ablaufs stehen jetzt hier.
 * Je Szene: --e = Auftritt (0 bis 1), --d = Abstand zur Mitte der Szene (−1 bis 1).
 */
const N = 5;
const glatt = (x: number) => { const v = Math.max(0, Math.min(1, x)); return v * v * (3 - 2 * v); };
const KOEPFE = ["p07", "p04", "p20", "p22", "p19", "p14", "p11", "p16"];
const Stern = () => <svg viewBox="0 0 24 24" aria-hidden><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.2 1.2-6.5L2.5 9.5l6.6-.9z" fill="currentColor" /></svg>;
const Haken = () => <svg viewBox="0 0 16 16" aria-hidden><path d="M3 8.6l3.3 3.3L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

export function BetaSiegel() {
  const { t } = useT();
  const [kurz, rest] = t("site.mp.beta").split(" · ");
  const ring = `${rest ?? kurz} · `;
  return (
    <span className="mf-siegel" role="img" aria-label={t("site.mp.beta")}>
      <svg viewBox="0 0 120 120" aria-hidden>
        <defs><path id="mf-ring" d="M60 60m-46 0a46 46 0 1 1 92 0a46 46 0 1 1 -92 0" /></defs>
        <text textLength="286" lengthAdjust="spacing"><textPath href="#mf-ring" textLength="286" lengthAdjust="spacing">{ring.repeat(3)}</textPath></text>
      </svg>
      <b aria-hidden>{kurz}</b>
    </span>
  );
}

export default function MarktFilm() {
  const { t } = useT();
  const ref = useRef<HTMLElement>(null);
  const [an, setAn] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { el.classList.add("ist-ruhig"); return; }
    const szenen = Array.from(el.querySelectorAll<HTMLElement>(".mf-s"));
    const balken = Array.from(el.querySelectorAll<HTMLElement>(".mf-zeit i"));
    let raf = 0;
    const mess = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const weg = Math.max(1, r.height - window.innerHeight);
      const x = Math.max(0, Math.min(1, -r.top / weg)) * (N - 1 + 0.3);
      el.style.setProperty("--x", x.toFixed(4));
      szenen.forEach((s, i) => {
        const d = Math.max(-1, Math.min(1, x - i));
        const e = i === 0 ? 1 : glatt((d + 0.62) / 0.5);
        s.style.setProperty("--d", d.toFixed(4));
        s.style.setProperty("--e", e.toFixed(4));
        s.style.setProperty("--a", glatt((d - 0.38) / 0.5).toFixed(4));
        s.style.visibility = e <= 0 || d >= 0.9 && i < N - 1 ? "hidden" : "visible";
      });
      balken.forEach((b, i) => b.style.setProperty("--b", Math.max(0, Math.min(1, x - i + 0.5)).toFixed(3)));
      setAn(Math.max(0, Math.min(N - 1, Math.round(x - 0.08))));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(mess); };
    mess();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); if (raf) cancelAnimationFrame(raf); };
  }, []);

  const kl = (i: number) => `mf-s mf-s${i}${an === i ? " ist-an" : ""}${an > i ? " war-an" : ""}`;
  const bild = (n: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="mf-foto" src={`/photos/film/${n}.webp`} alt="" loading={n === "start" ? "eager" : "lazy"} />
  );
  const titel = (i: number) => (
    <div className="mf-tx">
      <span className="mf-nr" aria-hidden>{i}</span>
      <h2>{t(`site.mp.ab.s${i}`)}</h2>
      <p>{t(`site.mp.ab.s${i}p`)}</p>
    </div>
  );

  return (
    <section className="mf" ref={ref} aria-label={t("site.mp.h")}>
      <div className="mf-buehne">
        {/* 0: Auftakt */}
        <div className={kl(0)}>
          <div className="mf-bild">{bild("start")}</div>
          <div className="mf-tx">
            <h1><span>{t("site.mp.h")}</span> <span>{t("site.mp.hp")}</span></h1>
            <p>{t("site.mp.p")}</p>
            <div className="mf-acts">
              <Link href="/register?von=marktplatz" className="mf-t is-voll">{t("site.mp.join")}</Link>
              <Link href="/demo-start?as=free" className="mf-t">{t("site.mp.try")}</Link>
            </div>
          </div>
          <BetaSiegel />
        </div>

        {/* 1: Einstellen */}
        <div className={kl(1)}>
          <div className="mf-bild">{bild("betrieb")}</div>
          {titel(1)}
          <div className="mf-g mf-auftrag" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/photos/k/praxis-raum-1.webp" alt="" />
            <b>Praxis Dr. Sommer</b><small>{t("site.mb.j1")}</small>
            <em>72 €</em>
          </div>
        </div>

        {/* 2: Benachrichtigen */}
        <div className={kl(2)}>
          <div className="mf-wellen" aria-hidden><i /><i /><i /></div>
          <div className="mf-koepfe" aria-hidden>
            {KOEPFE.map((k, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <span key={k} className={`k${i}`} style={{ ["--i" as string]: i }}><img src={`/kugel/${k}.webp`} alt="" loading="lazy" /></span>
            ))}
          </div>
          {titel(2)}
        </div>

        {/* 3: Zusagen */}
        <div className={kl(3)}>
          <div className="mf-bild">{bild("kraft")}</div>
          {titel(3)}
          <div className="mf-g mf-profil" aria-hidden>
            <b>Anna</b><small>{t("site.mb.nah")} · 3 km</small>
            <span className="mf-st">{[0, 1, 2, 3, 4].map((i) => <Stern key={i} />)}</span>
            <u><span>{t("site.mb.zusagen")}</span><Haken /></u>
          </div>
        </div>

        {/* 4: Bewerten */}
        <div className={kl(4)}>
          <div className="mf-bild">{bild("sterne")}</div>
          <div className="mf-sterne" aria-hidden>{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ ["--i" as string]: i }}><Stern /></i>)}</div>
          {titel(4)}
        </div>

        <div className="mf-zeit" aria-hidden>{Array.from({ length: N }, (_, i) => <i key={i} />)}</div>
      </div>
    </section>
  );
}

/** Zwei Tafeln, die sich beim Scrollen übereinander schieben: links das Foto, rechts die drei Punkte. */
export function MarktTafeln() {
  const { t } = useT();
  return (
    <section className="mf-tafeln">
      {(["frei", "firma"] as const).map((k) => (
        <article key={k} className={`mf-tafel ist-${k}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <div className="mf-tb"><img src={`/photos/film/${k === "frei" ? "glas" : "team"}.webp`} alt="" loading="lazy" /></div>
          <div className="mf-tt">
            <h2>{t(`site.mp.${k}.h`)}</h2>
            <ol>{[1, 2, 3].map((n) => <li key={n}><i aria-hidden>{n}</i><span><b>{t(`site.mp.${k}.${n}`)}</b>{t(`site.mp.${k}.${n}p`)}</span></li>)}</ol>
            <Link href={k === "frei" ? "/register?von=marktplatz" : "/register?von=marktplatz-betrieb"} className="mf-t is-voll">{t(`site.mp.${k}.cta`)}</Link>
          </div>
        </article>
      ))}
    </section>
  );
}

const H = 620;
const WAND: [string, number][][] = [
  [["w1", 948], ["w10", 413], ["w2", 930], ["w4", 1102], ["w12", 413], ["w5", 930]],
  [["w3", 930], ["w8", 1102], ["w11", 413], ["w6", 948], ["w7", 918], ["w9", 821]],
];
/** Fotowand: zwei Reihen, die beim Scrollen gegeneinander laufen. */
export function MarktWand() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const mess = () => { raf = 0; const r = el.getBoundingClientRect(); el.style.setProperty("--w", Math.max(0, Math.min(1, (window.innerHeight - r.top) / (window.innerHeight + r.height))).toFixed(4)); };
    const on = () => { if (!raf) raf = requestAnimationFrame(mess); };
    mess();
    window.addEventListener("scroll", on, { passive: true });
    return () => { window.removeEventListener("scroll", on); if (raf) cancelAnimationFrame(raf); };
  }, []);
  return (
    <div className="mf-wand" ref={ref} aria-hidden>
      {WAND.map((r, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <div key={i}>{[...r, ...r].map(([w, b], j) => <img key={j} src={`/photos/film/${w}.webp`} alt="" width={b} height={H} style={{ aspectRatio: `${b} / ${H}` }} loading="lazy" />)}</div>
      ))}
    </div>
  );
}
