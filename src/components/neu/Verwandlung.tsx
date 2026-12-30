"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Seide } from "@/lib/seide";
import s from "./neu.module.css";

/**
 * Nello trägt die App (Stefan, 30.12.2026): Im Kopf steht er groß und ruhig, die App-Ansichten liegen auf der Seide.
 * Beim Scrollen breitet er sich zum Behälter aus und bleibt immer hinter dem App-Fenster, das vor ihm groß wird. Nie steht das Fenster frei.
 * [data-kugel] gibt Ort und Größe im Kopf vor, .traeger die Fläche des Behälters.
 */
const WAND = "/media/neu/wand.webp"; // scripts/neu/wand.html, 8 x 5 Felder à 180 px, kachelt nahtlos
const HANDY = "/media/handy/heute.webp?v=11";
const FILM = "/media/buehne/";

const klemm = (x: number) => Math.max(0, Math.min(1, x));
const mix = (a: number, b: number, x: number) => a + (b - a) * x;
/** Weicher Verlauf von a nach b. */
const weich = (a: number, b: number, x: number) => { const y = klemm((x - a) / (b - a)); return y * y * y * (y * (y * 6 - 15) + 10); };

export default function Verwandlung({ children, titel, aria }: { children: ReactNode; titel: string; aria: string }) {
  const weg = useRef<HTMLDivElement>(null);
  const buehne = useRef<HTMLDivElement>(null);
  const flaeche = useRef<HTMLCanvasElement>(null);
  const traeger = useRef<HTMLDivElement>(null);
  const tafel = useRef<HTMLDivElement>(null);
  const kopf = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const W = weg.current!, B = buehne.current!, cv = flaeche.current!, T = traeger.current!, F = tafel.current!, K = kopf.current!, V = film.current!;
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)");
    let seide = Seide.auf(cv);
    let aus = false, da = false, sichtbar = true, spielt = false, bild = 0, vorher = 0, zeit = 0, fort = -1;
    const ziel = [0, 0], z = [0, 0];
    const m = { b: 1, h: 1, kx: 0, ky: 0, r: 200, tx: 0, ty: 0, tb: 1, th: 1, ecke: 28 };

    /** Orte einmal messen, nicht bei jedem Bild. */
    const messen = () => {
      m.b = B.clientWidth; m.h = B.clientHeight;
      const w0 = W.getBoundingClientRect(), k = W.querySelector("[data-kugel]")!.getBoundingClientRect();
      m.r = k.width / 2; m.kx = k.left - w0.left + m.r; m.ky = k.top - w0.top + m.r;
      m.tb = T.offsetWidth; m.th = T.offsetHeight; m.tx = T.offsetLeft + m.tb / 2; m.ty = T.offsetTop + m.th / 2;
      m.ecke = parseFloat(getComputedStyle(T).borderTopLeftRadius) || 0;
      // Höchstens rund 4 Mio. Bildpunkte, damit es auf großen Schirmen flüssig bleibt.
      const d = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4e6 / (m.b * m.h)));
      const cw = Math.round(m.b * d), ch = Math.round(m.h * d);
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    };
    const stand = () => {
      const strecke = W.offsetHeight - B.offsetHeight;
      const p = strecke > 0 ? klemm(-W.getBoundingClientRect().top / strecke) : 0;
      return ruhig.matches ? (p < 0.4 ? 0 : 1) : p;
    };

    const zeichnen = (v: number) => {
      const auf = weich(0.1, 0.72, v), gross = weich(0.2, 0.84, v);
      const x = mix(m.kx, m.tx, weich(0, 0.6, v)), y = mix(m.ky, m.ty, weich(0, 0.6, v)) + m.h * 0.04 * Math.sin(Math.PI * auf);
      K.style.opacity = String(1 - weich(0.08, 0.4, v));
      // Das Fenster kommt aus Nellos Mitte nach vorn und richtet sich auf.
      F.style.opacity = String(klemm((v - 0.2) / 0.1));
      F.style.transform = `translate3d(${(x - m.tx) * (1 - gross)}px,${(y - m.ty) * (1 - gross)}px,0) perspective(1400px) rotateX(${(1 - gross) * 26}deg) scale(${mix(0.16, 1, gross)})`;
      const soll = v > 0.7 && sichtbar && !ruhig.matches && V.offsetWidth > 0;
      if (soll !== spielt) { spielt = soll; if (soll) V.play().catch(() => {}); else V.pause(); }
      T.style.opacity = da ? "0" : String(auf); // ohne WebGL trägt der Verlauf aus dem CSS das Fenster
      if (!da || !seide) return;
      seide.malen({
        x, y, t: 8 + zeit, radius: m.r * mix(1, 1.25, auf), ruhe: 1, auf, kraft: mix(1.15, 1, auf),
        halbB: m.tb / 2, halbH: m.th / 2, ecke: m.ecke, bilder: 1 - weich(0.22, 0.52, v),
        bildX: 0.225 + zeit * 0.0042 + z[0] * 0.01, bildY: 0.31 + zeit * 0.0028 - z[1] * 0.014,
      }, m.b, m.h);
    };

    const lauf = (jetzt: number) => {
      const dt = Math.min((jetzt - vorher) / 1000, 0.05);
      vorher = jetzt; zeit += dt;
      const f = 1 - Math.exp(-dt * 10), p = stand();
      fort = Math.abs(p - fort) < 0.0004 ? p : fort + (p - fort) * f;
      z[0] += (ziel[0] - z[0]) * f * 0.2; z[1] += (ziel[1] - z[1]) * f * 0.2;
      zeichnen(fort);
      bild = requestAnimationFrame(lauf);
    };
    const schalten = () => {
      cancelAnimationFrame(bild);
      if (aus) return;
      if (fort < 0 || ruhig.matches) fort = stand();
      zeichnen(fort);
      if (ruhig.matches || !sichtbar || document.hidden) return;
      vorher = performance.now();
      bild = requestAnimationFrame(lauf);
    };
    const neu = () => { messen(); zeichnen(Math.max(fort, 0)); };
    const laden = () => {
      if (!seide) return;
      const img = new Image();
      img.onload = () => { if (aus || !seide) return; seide.wand(img); da = true; W.dataset.da = "1"; zeichnen(Math.max(fort, 0)); };
      img.src = WAND;
    };

    messen(); schalten(); laden();

    const groesse = new ResizeObserver(neu);
    groesse.observe(B); groesse.observe(W);
    const blick = new IntersectionObserver(([e]) => { sichtbar = e.isIntersecting; schalten(); });
    blick.observe(W);
    const zeigen = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      ziel[0] = Math.max(-1, Math.min(1, (2 * (e.clientX - m.kx)) / window.innerWidth));
      ziel[1] = Math.max(-1, Math.min(1, (2 * (m.ky - e.clientY)) / window.innerHeight));
    };
    const rollen = () => { if (ruhig.matches) { fort = stand(); zeichnen(fort); } };
    const verloren = (e: Event) => { e.preventDefault(); da = false; delete W.dataset.da; };
    const zurueck = () => { seide = Seide.auf(cv); laden(); };
    window.addEventListener("pointermove", zeigen, { passive: true });
    window.addEventListener("scroll", rollen, { passive: true });
    document.addEventListener("visibilitychange", schalten);
    ruhig.addEventListener("change", schalten);
    cv.addEventListener("webglcontextlost", verloren);
    cv.addEventListener("webglcontextrestored", zurueck);
    return () => {
      aus = true;
      cancelAnimationFrame(bild);
      groesse.disconnect(); blick.disconnect();
      window.removeEventListener("pointermove", zeigen);
      window.removeEventListener("scroll", rollen);
      document.removeEventListener("visibilitychange", schalten);
      ruhig.removeEventListener("change", schalten);
      cv.removeEventListener("webglcontextlost", verloren);
      cv.removeEventListener("webglcontextrestored", zurueck);
      seide?.weg();
    };
  }, []);

  return (
    <div ref={weg} className={s.weg}>
      <div ref={buehne} className={s.buehne}>
        <div ref={traeger} className={s.traeger} aria-hidden />
        <canvas ref={flaeche} className={s.flaeche} aria-hidden />
        <div ref={tafel} className={s.tafel}>
          <div className={s.fenster} role="img" aria-label={aria}>
            <div className={s.leiste} aria-hidden>
              <span className={s.punkte}><i /><i /><i /></span>
              <span className={s.reiter}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/stundello-s-stahl.png?v=8" alt="" />{titel}
              </span>
              <span className={s.plus}>+</span>
            </div>
            <video ref={film} muted playsInline loop preload="none" poster={`${FILM}schicht-poster.webp?v=11`} aria-hidden>
              <source src={`${FILM}schicht.mp4?v=11`} type="video/mp4" />
            </video>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={s.handy} src={HANDY} alt={aria} loading="lazy" />
        </div>
      </div>
      <div ref={kopf} className={s.oben}>{children}</div>
    </div>
  );
}
