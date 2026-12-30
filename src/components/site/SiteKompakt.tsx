"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n/client";
import Iris from "@/components/Iris";
import SiteSchutz from "./SiteSchutz";
import { useInView } from "./useInView";

/**
 * Nach dem Nello-Slider (Stefan, 16.12.2026): zuerst "Zeiten, die stimmen" (Standortprüfung, Protokoll,
 * Lohn im Vertrag), dann nebeneinander Marktplatz und Umzug aus der alten App, jeweils mit einer
 * lebendigen Zeichnung aus der App ohne Kasten dahinter. Beispieldaten.
 */
const Haken = () => (
  <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>
);

function Jobs() {
  const { t } = useT();
  const [an, setAn] = useState(false);
  const [km, setKm] = useState(2);
  const jobs = [
    { n: "Praxis am Stadtpark", z: t("site.kp.j1"), ico: "objekte" },
    { n: "Kita Sonnenhof", z: t("site.kp.j2"), ico: "home" },
  ];
  // Umkreis wechselt von selbst (5, 10, 25 km), ein Klick wählt direkt.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setKm((k) => (k + 1) % 3), 2600);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="kp-vis kp-jobs kp-mk" aria-hidden>
      <div className="kp-mk-km">
        {[5, 10, 25].map((v, i) => (
          <button key={v} type="button" tabIndex={-1} className={i === km ? "is-on" : ""} onClick={() => setKm(i)}>{v} km</button>
        ))}
      </div>
      {jobs.map((j, i) => (
        <div key={j.n} className="kp-c kp-job kp-mk-job" style={{ ["--n" as string]: i }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="kp-mk-ico" src={`/icons3d/bunt/${j.ico}.png`} alt="" width={52} height={52} draggable={false} />
          <span className="kp-ct"><b>{j.n}</b><small>{j.z}</small></span>
          {i === 0
            ? <button type="button" tabIndex={-1} className={`kp-take${an ? " is-on" : ""}`} onClick={() => setAn((x) => !x)}><em>{t("site.kp.take")}</em><em><Haken />{t("site.kp.taken")}</em></button>
            : <span className="kp-take kp-take-auto"><em>{t("site.kp.take")}</em><em><Haken />{t("site.kp.taken")}</em></span>}
        </div>
      ))}
    </div>
  );
}

function Umzug() {
  const { t } = useT();
  const files = ["Team.xlsx", "Objekte.pdf", "Dienstplan.jpg"];
  const eintr = ["Ana Kovač", "Praxis am Stadtpark", "Mo 06:00–09:30"];
  return (
    <div className="kp-vis kp-um" aria-hidden>
      <div className="kp-files">
        {files.map((f, i) => <span key={f} className="kp-c kp-file" style={{ ["--n" as string]: i }}>{f}</span>)}
      </div>
      <div className="kp-iris"><Iris state="reasoning" size={54} tone="blau" /><small>{t("site.kp.liest")}</small></div>
      <div className="kp-ents">
        {eintr.map((e, i) => <span key={e} className="kp-c kp-ent" style={{ ["--n" as string]: i }}><i><Haken /></i>{e}</span>)}
      </div>
    </div>
  );
}


/** Umzug als Bild: alte Dateien lösen sich links in Punkte auf, Nello liest sie, rechts landen sie sortiert in der Stundello-App und die Person wird eingeladen. */
function UmzugBild() {
  const { t } = useT();
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const files = ["Team.xlsx", "Objekte.pdf", "Dienstplan.jpg", "Excel.csv"];
  const rows = ["Ana Kovač", "Praxis am Stadtpark", "Mo 06:00–09:30", "Jonas Weber"];
  useEffect(() => {
    const b0 = box.current, c0 = cv.current;
    if (!b0 || !c0) return;
    const b: HTMLDivElement = b0, c: HTMLCanvasElement = c0;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fe = Array.from(b.querySelectorAll<HTMLElement>(".ub-file"));
    const re = Array.from(b.querySelectorAll<HTMLElement>(".ub-row"));
    const ir = b.querySelector<HTMLElement>(".ub-iris")!;
    const inv = b.querySelector<HTMLElement>(".ub-inv")!;
    if (reduce) { re.forEach((e) => e.classList.add("is-on")); fe.forEach((e) => e.classList.add("is-weg")); inv.classList.add("is-on"); return; }
    let W = 0, H = 0, dpr = 1;
    const size = () => { const r = b.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1); W = r.width; H = r.height; c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); };
    size();
    const ro = new ResizeObserver(size); ro.observe(b);
    const rect = (e: HTMLElement) => { const br = b.getBoundingClientRect(), r = e.getBoundingClientRect(); return { x: r.left - br.left, y: r.top - br.top, w: r.width, h: r.height }; };
    type P = { s: number; a: number; b: number; ax: number; ay: number; cx: number; cy: number; ox: number; oy: number; tx: number; ty: number; r: number; k: number };
    const T = 11;
    const D = fe.map((_, i) => 0.7 + i * 0.85);
    let ps: P[] = [];
    let spawned = -1, t0 = performance.now(), run = false, raf = 0;
    const rnd = (a: number, b2: number) => a + Math.random() * (b2 - a);
    function spawn(i: number) {
      const f = rect(fe[i]), ic = rect(ir), tr = rect(re[i]);
      const cx = ic.x + ic.w / 2, cy = ic.y + ic.h / 2;
      const n = 54;
      for (let k = 0; k < n; k++) {
        const sx = f.x + rnd(0.05, 0.95) * f.w, sy = f.y + rnd(0.1, 0.9) * f.h;
        const tx = tr.x + rnd(0.04, 0.96) * tr.w, ty = tr.y + rnd(0.15, 0.85) * tr.h;
        ps.push({ s: D[i] + (k / n) * 0.7, a: rnd(0.9, 1.35), b: rnd(0.85, 1.25), ax: sx, ay: sy, cx: cx + rnd(-10, 10), cy: cy + rnd(-10, 10), ox: (sx + cx) / 2 + rnd(-60, 60), oy: (sy + cy) / 2 + rnd(-70, 70), tx, ty, r: rnd(1.1, 2.3), k: i });
      }
    }
    const bez = (x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, u: number) => { const v = 1 - u; return [v * v * x0 + 2 * v * u * x1 + u * u * x2, v * v * y0 + 2 * v * u * y1 + u * u * y2]; };
    const ease = (u: number) => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
    function frame(now: number) {
      const t = ((now - t0) / 1000) % T;
      const ink = getComputedStyle(b).color;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.clearRect(0, 0, W, H);
      // Ablauf je Datei
      fe.forEach((e, i) => { e.classList.toggle("is-weg", t > D[i] && t < T - 1.2); });
      re.forEach((e, i) => { e.classList.toggle("is-on", t > D[i] + 2.3 && t < T - 0.9); });
      inv.classList.toggle("is-on", t > D[3] + 3.2 && t < T - 0.9);
      ir.classList.toggle("is-aktiv", t > 0.6 && t < D[3] + 3);
      if (t < 0.2) { if (spawned !== -1) { spawned = -1; ps = []; } }
      for (let i = spawned + 1; i < fe.length; i++) { if (t >= D[i]) { spawn(i); spawned = i; } else break; }
      ps = ps.filter((p) => t - p.s < p.a + p.b + 0.2);
      for (const p of ps) {
        const u = t - p.s; if (u < 0) continue;
        let x: number, y: number, al: number, col = ink;
        if (u < p.a) { const e = ease(u / p.a); [x, y] = bez(p.ax, p.ay, p.ox, p.oy, p.cx, p.cy, e); al = Math.min(1, u * 5) * 0.85; }
        else if (u < p.a + p.b) {
          const e = ease((u - p.a) / p.b);
          const mx = (p.cx + p.tx) / 2, my = (p.cy + p.ty) / 2 + (p.ty < p.cy ? -40 : 40) * (p.k % 2 ? 1 : -1);
          [x, y] = bez(p.cx, p.cy, mx, my, p.tx, p.ty, e); al = 0.95 - e * 0.4; col = "#4698ef";
        } else continue;
        ctx!.globalAlpha = al; ctx!.fillStyle = col; ctx!.beginPath(); ctx!.arc(x, y, p.r, 0, 6.2832); ctx!.fill();
      }
      ctx!.globalAlpha = 1;
      if (run) raf = requestAnimationFrame(frame);
    }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !run) { run = true; t0 = performance.now(); spawned = -1; ps = []; raf = requestAnimationFrame(frame); }
      else if (!e.isIntersecting) { run = false; cancelAnimationFrame(raf); }
    }, { threshold: 0.25 });
    io.observe(b);
    return () => { run = false; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); };
  }, []);
  return (
    <div className="ub" ref={box} aria-hidden>
      <canvas ref={cv} className="ub-cv" />
      <div className="ub-files">
        {files.map((f, i) => <span key={f} className="ub-file" style={{ ["--n" as string]: i }}>{f}</span>)}
      </div>
      <div className="ub-iris"><Iris state="reasoning" size={64} tone="blau" /><small>{t("site.kp.liest")}</small></div>
      <div className="ub-app">
        <div className="ub-app-h"><Iris size={22} tone="grau" /><b>Stundello</b></div>
        {rows.map((r, i) => (
          <span key={r} className="ub-row" style={{ ["--n" as string]: i }}>
            <i><Haken /></i><span>{r}</span>
            {i === 0 && <em className="ub-inv"><Haken />{t("site.uz.invited")}</em>}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Popup "So einfach geht's": die vier Schritte des Umzugs, oben die kleine Zeichnung. */
function UmzugPopup({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  const [da, setDa] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setDa(true));
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", esc);
    const alt = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { cancelAnimationFrame(id); document.removeEventListener("keydown", esc); document.body.style.overflow = alt; };
  }, [onClose]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className={`site-scope kp-pop${da ? " is-in" : ""}`} role="dialog" aria-modal="true" aria-label={t("site.uz.pop.h")} onClick={onClose}>
      <div className="kp-pop-card kp is-sicht" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="kp-pop-x" onClick={onClose} aria-label={t("site.uz.pop.close")}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
        <h3 className="kp-pop-h">{t("site.uz.pop.h")}</h3>
        <p className="kp-pop-p">{t("site.uz.pop.p")}</p>
        <Umzug />
        <ol className="kp-pop-steps">
          {[1, 2, 3, 4].map((n) => (
            <li key={n} style={{ ["--n" as string]: n }}>
              <i>{n}</i>
              <span><b>{t(`site.uz.s${n}.h`)}</b><em>{t(`site.uz.s${n}.p`)}</em></span>
            </li>
          ))}
        </ol>
        <div className="kp-pop-act">
          <Link prefetch={false} href="/register?von=umzug" className="kp-btn">{t("site.uz.btn")}</Link>
          <small>{t("site.uz.note")}</small>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Zweite Zeile der Überschrift wechselt: Screenshot, Foto, Excel, PDF, Text. Wort für Wort, ruhig. */
const UZ_KEYS = ["site.uz.h2b", "site.uz.r2", "site.uz.r3", "site.uz.r4", "site.uz.r5"];
function UzWechsel() {
  const { t } = useT();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setI((n) => (n + 1) % UZ_KEYS.length), 2800);
    return () => window.clearInterval(id);
  }, []);
  return (
    <span className="uzb-w" key={i} aria-live="polite">
      {t(UZ_KEYS[i]).split(/\s+/).map((w, n) => <span key={n} className="uzb-wd" style={{ ["--w" as string]: n }}>{w} </span>)}
    </span>
  );
}

export default function SiteKompakt() {
  const [pop, setPop] = useState(false);
  const { t } = useT();
  const { ref, visible } = useInView<HTMLElement>(0.25);
  return (
    <>
      <SiteSchutz />
      <section ref={ref} className={`kp uzb${visible ? " is-sicht" : ""}`} aria-label={t("site.uz.h2a")}>
        <div className="uzb-in">
          <div className="uzb-tx">
            <h2 className="uzb-h">{t("site.uz.h2a")}</h2>
            <p className="uzb-p">{t("site.uz.band")}</p>
            <div className="uzb-acts">
              <Link href="/wechsel" prefetch={false} className="kp-btn">{t("site.uz.btn")}</Link>
              <button type="button" className="kp-more" onClick={() => setPop(true)}>{t("site.uz.pop.btn")}</button>
            </div>
          </div>
          <div className="uzb-vis"><UmzugBild /></div>
        </div>
      </section>
      {pop && <UmzugPopup onClose={() => setPop(false)} />}
    </>
  );
}
