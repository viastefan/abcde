"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Marktplatz als Film (Stefan, 26.12.2026, 18:51: „auf ganze Seite, smoother, am Handy echt scrollen"): fünf Szenen,
 * jede füllt den ganzen Bildschirm und klebt oben (position: sticky). Die nächste schiebt sich beim Scrollen von unten
 * darüber, die vorige weicht leicht nach hinten. Das Schieben macht der Browser selbst, kein Skript: es läuft 1:1 mit dem Finger.
 * --p läuft über die ganze Szene: Bild und Schrift ziehen immer leicht mit, es steht beim Scrollen nie etwas still.
 * Das Skript führt nur die Bewegung IN der Szene weich nach: --e = wie weit die Szene da ist, --a = wie weit die nächste sie verdeckt.
 * Kopfzeile: html[data-kopf="weiss"], solange eine dunkle Szene darunter steht.
 */
const N = 5;
const HELL = [false, false, true, true, false];
const klemm = (x: number) => Math.max(0, Math.min(1, x));
const KOEPFE = ["p07", "p04", "p20", "p22", "", "p19", "p14", "p11", "p16"];
const Glocke = () => <svg viewBox="0 0 24 24" aria-hidden><path d="M6 10a6 6 0 1 1 12 0c0 4.6 1.8 6 1.8 6H4.2S6 14.6 6 10zM10 19.5a2.2 2.2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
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
    const root = document.documentElement;
    let raf = 0, ist = -1, H = 0, S = 0;
    const zeichne = (x: number) => {
      szenen.forEach((s, i) => {
        s.style.setProperty("--e", (i ? klemm((x - i * S + H) / H) : 1).toFixed(4));
        s.style.setProperty("--p", (i < N - 1 ? klemm((x - i * S) / S) : 0).toFixed(4));
        s.style.setProperty("--a", (i < N - 1 ? klemm((x - (i + 1) * S + H) / H) : 0).toFixed(4));
      });
      balken.forEach((b, i) => b.style.setProperty("--b", klemm((x - i * S + H * 0.5) / S).toFixed(3)));
      el.style.setProperty("--x", (x / (S * N)).toFixed(4));
      setAn(Math.max(0, Math.min(N - 1, Math.floor((x + H * 0.45) / S))));
    };
    const lauf = () => {
      raf = 0;
      const soll = -el.getBoundingClientRect().top;
      // Weich nachführen: Mausräder springen, die Bewegung in der Szene soll trotzdem gleiten.
      ist = ist < 0 && soll <= 0 ? soll : ist + (soll - ist) * 0.16;
      if (Math.abs(soll - ist) < 0.4) ist = soll;
      zeichne(ist);
      // Kopfzeile: weiß auf dunklen Szenen, dunkel auf hellen, danach wieder wie überall.
      const im = soll > -40 && soll < el.offsetHeight - 40;
      const wo = (y: number) => Math.max(0, Math.min(N - 1, Math.floor((soll + y) / S)));
      const da = wo(34);
      el.classList.toggle("fuss-hell", HELL[wo(H - 28)]);
      if (im) root.dataset.kopf = HELL[da] ? "klar" : "weiss"; else delete root.dataset.kopf;
      if (ist !== soll) raf = requestAnimationFrame(lauf);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(lauf); };
    const mass = () => { H = szenen[0].offsetHeight; S = H * 1.32; ist = -el.getBoundingClientRect().top; on(); };
    mass();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", mass);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", mass); if (raf) cancelAnimationFrame(raf); delete root.dataset.kopf; };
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
        <div className="mf-zeit" aria-hidden><span>{Array.from({ length: N }, (_, i) => <i key={i} />)}</span></div>
        {/* 0: Auftakt */}
        <div className={kl(0)}><div className="mf-i">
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
        </div></div>

        {/* 1: Einstellen */}
        <div className={kl(1)}><div className="mf-i">
          <div className="mf-bild">{bild("betrieb")}</div>
          {titel(1)}
          <div className="mf-g mf-auftrag" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/photos/k/praxis-raum-1.webp" alt="" />
            <b>Praxis Dr. Sommer</b><small>{t("site.mb.j1")}</small>
            <em>72 €</em>
          </div>
        </div></div>

        {/* 2: Benachrichtigen */}
        <div className={kl(2)}><div className="mf-i">
                    <div className="mf-koepfe" aria-hidden>
            {KOEPFE.map((k, i) => (
              <span key={i} className={k ? "" : "ist-ruf"} style={{ ["--i" as string]: k ? 1 + Math.abs((i % 3) - 1) + Math.abs(Math.floor(i / 3) - 1) : 0 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {k ? <img src={`/kugel/${k}.webp`} alt="" loading="lazy" /> : <Glocke />}
              </span>
            ))}
          </div>
          {titel(2)}
        </div></div>

        {/* 3: Zusagen */}
        <div className={kl(3)}><div className="mf-i">
          <div className="mf-bild">{bild("kraft-2")}</div>
          {titel(3)}
          <div className="mf-g mf-profil" aria-hidden>
            <b>Anna</b><small>{t("site.mb.nah")} · 3 km</small>
            <span className="mf-st">{[0, 1, 2, 3, 4].map((i) => <Stern key={i} />)}</span>
            <u><span>{t("site.mb.zusagen")}</span><Haken /></u>
          </div>
        </div></div>

        {/* 4: Bewerten */}
        <div className={kl(4)}><div className="mf-i">
          <div className="mf-bild">{bild("sterne")}</div>
          <div className="mf-sterne" aria-hidden>{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ ["--i" as string]: i }}><Stern /></i>)}</div>
          {titel(4)}
        </div></div>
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
