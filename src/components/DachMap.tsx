"use client";

import { useEffect, useRef } from "react";
import { useT } from "@/lib/i18n/client";
import { DACH_PUNKTE_AT, DACH_PUNKTE_CH, DACH_PUNKTE_DE } from "@/lib/dachPunkte";

/**
 * DACH-Einzugsgebiet im Hero (Stefan, 13.12.2026): „Pfeil mit Deutschland
 * … DACH-Raum ist unser Einzugsgebiet.“ Echte Ländergrenzen (Natural
 * Earth über world-atlas, gemeinfrei), vereinfacht und fest eingebacken —
 * kein Kartendienst, kein Laden. Länder als ruhige Flächen ohne Linien,
 * ein paar Städte als Punkte, daneben ein handgezeichneter Pfeil auf die
 * Beschriftung.
 */
const W = 400;
const H = 498.4;
const CITIES: [string, number, number][] = [["Berlin",267.2,137.1],["Hamburg",146.7,81.4],["München",202.7,373.6],["Köln",39,222.4],["Wien",372.4,369.8],["Zürich",95,415.2],["Frankfurt",99.9,267.2]];

export default function DachMap({ className = "" }: { className?: string }) {
  const { t } = useT();
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Punkte: Ziel im Raster, Start verstreut. Stärke je Land (DE voll, AT und CH etwas leiser).
    type P = { x: number; y: number; sx: number; sy: number; a: number; d: number };
    const pts: P[] = [];
    const add = (arr: number[], a: number) => {
      for (let i = 0; i < arr.length; i += 2) {
        const x = arr[i], y = arr[i + 1];
        const w = Math.random() * Math.PI * 2, r = 60 + Math.random() * 190;
        pts.push({ x, y, sx: x + Math.cos(w) * r, sy: y + Math.sin(w) * r, a, d: Math.random() * 0.55 + (y / H) * 0.35 });
      }
    };
    add(DACH_PUNKTE_DE, 1); add(DACH_PUNKTE_AT, 0.62); add(DACH_PUNKTE_CH, 0.62);
    let raf = 0, t0 = 0, sichtbar = false, gestartet = false, w = 0, h = 0, farbe = "46,134,232";
    const mass = () => {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      farbe = document.documentElement.classList.contains("dark") ? "140,195,251" : "46,134,232";
    };
    const zeichne = (zeit: number) => {
      if (!t0) t0 = zeit;
      const s = (zeit - t0) / 1000;
      const k = w / (W + 16);
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) {
        // Einflug: jeder Punkt mit eigener Verzögerung, weich ausgebremst.
        const e = ruhig ? 1 : Math.min(1, Math.max(0, (s - p.d) / 1.5));
        const f = 1 - Math.pow(1 - e, 4);
        // Danach eine ruhige Welle, die schräg über die Karte läuft.
        const welle = ruhig ? 0 : Math.sin(p.x * 0.022 + p.y * 0.016 - s * 1.15);
        const x = (p.sx + (p.x - p.sx) * f + 8) * k;
        const y = (p.sy + (p.y - p.sy) * f + 8 + welle * 0.9 * f) * k;
        const rad = (1.45 + welle * 0.42 * f) * k;
        ctx.fillStyle = `rgba(${farbe},${(p.a * (0.3 + 0.26 * (welle * 0.5 + 0.5)) * (0.25 + 0.75 * f)).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(x, y, Math.max(0.6, rad), 0, 6.283); ctx.fill();
      }
      // Städte: heller Punkt mit ruhigem Schein.
      CITIES.forEach(([, cx, cy], i) => {
        const e = ruhig ? 1 : Math.min(1, Math.max(0, (s - 1.3 - i * 0.12) / 0.6));
        if (!e) return;
        const puls = ruhig ? 0.5 : (Math.sin(s * 1.6 - i * 0.9) * 0.5 + 0.5);
        const x = (cx + 8) * k, y = (cy + 8) * k;
        ctx.fillStyle = `rgba(${farbe},${(0.1 + 0.1 * puls) * e})`;
        ctx.beginPath(); ctx.arc(x, y, (7 + puls * 5) * k, 0, 6.283); ctx.fill();
        ctx.fillStyle = `rgba(${farbe},${e})`;
        ctx.beginPath(); ctx.arc(x, y, 3.6 * k * e, 0, 6.283); ctx.fill();
      });
      if (sichtbar && !ruhig) raf = requestAnimationFrame(zeichne);
    };
    mass();
    const io = new IntersectionObserver((es) => {
      sichtbar = es.some((x) => x.isIntersecting);
      cancelAnimationFrame(raf);
      if (sichtbar) { gestartet = true; raf = requestAnimationFrame(zeichne); }
    }, { threshold: 0.15 });
    io.observe(cv);
    const neu = () => { mass(); if (gestartet && (ruhig || !sichtbar)) zeichne(performance.now()); };
    const ro = new ResizeObserver(neu); ro.observe(cv);
    const mo = new MutationObserver(neu); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); mo.disconnect(); };
  }, []);
  return (
    <figure className={`dach relative ${className}`} aria-label={t("site.dach.label")}>
      <canvas ref={ref} className="dach-punkte block w-full" style={{ aspectRatio: `${W + 16} / ${H + 16}` }} aria-hidden />
      <figcaption className="dach-cap">
        <svg className="dach-arrow" viewBox="0 0 120 80" aria-hidden>
          <path d="M6 10 C 40 6, 78 18, 96 56" className="dach-arrow-line" />
          <path d="M84 50 L 97 60 L 101 44" className="dach-arrow-line dach-arrow-head" />
        </svg>
        <span className="block text-[17px] font-extrabold leading-tight text-ink sm:text-[19px]">{t("site.dach.cap1")}</span>
        <span className="mt-1 block text-[14px] font-semibold text-soft sm:text-[15px]">{t("site.dach.cap2")}</span>
      </figcaption>
    </figure>
  );
}
