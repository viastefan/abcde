"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Portrait-Kugel der Website (Muster: die Community-Kugel von
 * forma-si.de — für Schifta adaptiert: eigene Porträts, Farbwelt
 * Weiß/Blau/Violett, kein Orange). 24 echte Portrait-Fotos
 * (Unsplash, Nachweis in public/kugel/CREDITS.md — Symbolbilder,
 * keine Kunden) ordnen sich als überlappendes Cluster (Fibonacci-
 * Gitter, fester Seed → Server- und Client-Render identisch).
 *
 * Interaktion wie im Vorbild: Hover lässt einen Kreis ×1,17 wachsen,
 * Klick/Tap löst einen Pop (×1,30) mit ausklingendem Ring aus.
 * Beim Ins-Bild-Scrollen fahren die Kreise aus einer Streuposition
 * ein (nur mit JS und ohne Reduced Motion; sonst steht das Cluster
 * ruhig da). Mobil zählt der Tap, kein Hover nötig.
 */
const N = 24;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Kreis = {
  tx: number;
  ty: number;
  scx: number;
  scy: number;
  d: number;
  to: number;
  so: number;
  dly: number;
  zi: number;
  bild: number;
};

function baue(luecke: boolean): Kreis[] {
  const rnd = mulberry32(20261211);
  const bilder = Array.from({ length: N }, (_, i) => i + 1);
  for (let i = bilder.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [bilder[i], bilder[j]] = [bilder[j], bilder[i]];
  }
  // Mit Iris in der Mitte: drei gleichmaessige Ringe um die Mitte (7 + 8 + 9 = 24),
  // gegeneinander versetzt, damit alles um Aven herum zentriert steht.
  const RINGE = [{ n: 7, r: 0.5, off: 0.2 }, { n: 8, r: 0.76, off: 0.55 }, { n: 9, r: 1, off: 0.05 }];
  const ringPos: { r: number; w: number }[] = [];
  RINGE.forEach((g) => { for (let k = 0; k < g.n; k++) ringPos.push({ r: g.r, w: ((k + g.off) / g.n) * Math.PI * 2 }); });
  return Array.from({ length: N }, (_, i) => {
    if (luecke) {
      const q = ringPos[i];
      const z = 1 - q.r * q.r * 0.6;
      return {
        tx: 50 + 41 * q.r * Math.cos(q.w),
        ty: 50 + 41 * q.r * Math.sin(q.w),
        scx: Math.round((rnd() - 0.5) * 340),
        scy: Math.round((rnd() - 0.5) * 260),
        d: Math.round((52 + rnd() * 34) * 0.92),
        to: 1,
        so: Math.round((0.25 + rnd() * 0.4) * 100) / 100,
        dly: Math.round(q.r * 0.9 * 1000) / 1000 + Math.round(rnd() * 150) / 1000,
        zi: Math.round(z * 10),
        bild: bilder[i],
      };
    }
    const r0 = Math.sqrt((i + 0.5) / N);
    const r = r0;
    const winkel = i * GOLDEN;
    const z = 1 - r * r;
    return {
      tx: 50 + 42 * r * Math.cos(winkel),
      ty: 50 + 40 * r * Math.sin(winkel),
      scx: Math.round((rnd() - 0.5) * 340),
      scy: Math.round((rnd() - 0.5) * 260),
      d: Math.round(46 + 50 * z),
      to: Math.round((0.6 + 0.4 * z) * 100) / 100,
      so: Math.round((0.25 + rnd() * 0.4) * 100) / 100,
      dly: Math.round(r * 0.18 * 1000) / 1000,
      zi: Math.round(z * 10),
      bild: bilder[i],
    };
  });
}
const kreiseNormal = baue(false);
const kreiseLuecke = baue(true);


export default function TeamKugel({ bilder, ziehen = false, luecke = false, mitte: mitteKnoten }: { bilder?: readonly string[]; ziehen?: boolean; luecke?: boolean; mitte?: React.ReactNode } = {}) {
  const kreise = luecke ? kreiseLuecke : kreiseNormal;
  const ref = useRef<HTMLDivElement>(null);
  const [entered, setEntered] = useState(false);
  const [armed, setArmed] = useState(false);
  const [pop, setPop] = useState<number | null>(null);
  // Ziehen & Verschmelzen (Stefan, 15.12.2026, 21:12): Kreis greifen, auf
  // einen anderen ziehen -> er rastet daneben ein, beide pulsen kurz und
  // behalten einen feinen Kupfer-Ring als Zeichen, dass sie zusammenhängen.
  const [off, setOff] = useState<Record<number, { x: number; y: number }>>({});
  const [zug, setZug] = useState<{ i: number; sx: number; sy: number; bx: number; by: number } | null>(null);
  const [fus, setFus] = useState<Record<number, true>>({});
  const [blitz, setBlitz] = useState<number[]>([]);
  const [ebene, setEbene] = useState<Record<number, number>>({});
  const stufe = useRef(60);
  const zog = useRef(false);
  // Weiches Schweben + Maus-Folgen (Stefan, 15.12.2026, 21:25): ein rAF-Takt
  // schreibt translate/scale direkt an die Kreise (kein React-Render pro Frame,
  // kein Hover-Umschalten -> kein Flackern). Alle Kreise ziehen ruhig zur Maus,
  // die nahen etwas mehr und wachsen sanft; ohne Maus schweben sie leicht.
  const els = useRef<(HTMLSpanElement | null)[]>([]);
  const offRef = useRef(off);
  offRef.current = off;
  const zugRef = useRef<number | null>(null);
  zugRef.current = zug?.i ?? null;
  const maus = useRef<{ x: number; y: number; an: boolean }>({ x: 0, y: 0, an: false });
  const jetzt = useRef(kreise.map(() => ({ x: 0, y: 0, s: 1 })));

  useEffect(() => {
    if (!ziehen) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const disc = ref.current?.querySelector(".kugel__disc") as HTMLElement | null;
    if (!disc) return;
    const onMove = (e: PointerEvent) => {
      const r = disc.getBoundingClientRect();
      maus.current = { x: e.clientX - r.left, y: e.clientY - r.top, an: true };
    };
    const onLeave = () => { maus.current.an = false; };
    const stage = ref.current!;
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerleave", onLeave);
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const W = disc.clientWidth;
      const H = disc.clientHeight;
      const m = maus.current;
      const t = (now - t0) / 1000;
      kreise.forEach((c, i) => {
        const el = els.current[i];
        if (!el) return;
        const o = offRef.current[i] ?? { x: 0, y: 0 };
        const cur = jetzt.current[i];
        if (zugRef.current === i) {
          cur.x += (o.x - cur.x) * 0.35; cur.y += (o.y - cur.y) * 0.35; cur.s += (1.06 - cur.s) * 0.12;
        } else {
          const tiefe = 0.4 + c.zi / 10;
          let zx = o.x + Math.sin(t * 0.5 + i * 1.7) * 3 * tiefe;
          let zy = o.y + Math.cos(t * 0.42 + i * 2.3) * 3 * tiefe;
          let zs = 1;
          if (m.an) {
            const cx = (c.tx / 100) * W + o.x;
            const cy = (c.ty / 100) * H + o.y;
            const dx = m.x - cx;
            const dy = m.y - cy;
            const d = Math.hypot(dx, dy);
            const nah = Math.exp(-d / 140);
            zx += (m.x - W / 2) * 0.035 * tiefe + dx * 0.08 * nah;
            zy += (m.y - H / 2) * 0.035 * tiefe + dy * 0.08 * nah;
            zs = 1 + 0.08 * nah;
          }
          cur.x += (zx - cur.x) * 0.035;
          cur.y += (zy - cur.y) * 0.035;
          cur.s += (zs - cur.s) * 0.045;
        }
        el.style.translate = `${cur.x.toFixed(2)}px ${cur.y.toFixed(2)}px`;
        el.style.scale = cur.s.toFixed(4);
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerleave", onLeave);
    };
  }, [ziehen]);
  const { t } = useT();

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setEntered(true);
      return;
    }
    // Erst Streuposition einnehmen (ein Frame), dann bei Sichtbarkeit
    // einsammeln — ohne JS steht das Cluster von Anfang an geordnet da.
    setArmed(true);
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setEntered(true);
          io.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const mitte = (i: number, W: number, H: number) => {
    const c = kreise[i];
    const o = off[i] ?? { x: 0, y: 0 };
    return { x: (c.tx / 100) * W + o.x, y: (c.ty / 100) * H + o.y };
  };

  const greifen = (i: number, e: React.PointerEvent<HTMLSpanElement>) => {
    if (!ziehen) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    zog.current = false;
    const o = off[i] ?? { x: 0, y: 0 };
    setZug({ i, sx: e.clientX, sy: e.clientY, bx: o.x, by: o.y });
  };
  const bewegen = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!zug) return;
    const dx = e.clientX - zug.sx;
    const dy = e.clientY - zug.sy;
    if (Math.abs(dx) + Math.abs(dy) > 4) zog.current = true;
    setOff((o) => ({ ...o, [zug.i]: { x: zug.bx + dx, y: zug.by + dy } }));
  };
  const loslassen = () => {
    if (!zug) return;
    const box = ref.current?.querySelector(".kugel__disc")?.getBoundingClientRect();
    const i = zug.i;
    setZug(null);
    if (!box || !zog.current) return;
    const a = mitte(i, box.width, box.height);
    let best = -1;
    let bestD = Infinity;
    kreise.forEach((c, j) => {
      if (j === i) return;
      const b = mitte(j, box.width, box.height);
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < (kreise[i].d + c.d) / 2 && d < bestD) { best = j; bestD = d; }
    });
    if (best < 0) return;
    const b = mitte(best, box.width, box.height);
    const len = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    // halb dahinter: der gezogene Kreis rutscht zur Hälfte hinter den anderen
    const abst = (kreise[i].d + kreise[best].d) / 4;
    const nx = b.x + ((a.x - b.x) / len) * abst;
    const ny = b.y + ((a.y - b.y) / len) * abst;
    setOff((o) => ({ ...o, [i]: { x: nx - (kreise[i].tx / 100) * box.width, y: ny - (kreise[i].ty / 100) * box.height } }));
    setFus((f) => ({ ...f, [i]: true, [best]: true }));
    stufe.current += 2;
    setEbene((e) => ({ ...e, [i]: stufe.current, [best]: stufe.current + 1 }));
    setBlitz([i, best]);
    window.setTimeout(() => setBlitz([]), 800);
  };

  const onPop = (i: number) => {
    if (zog.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setPop(i);
    window.setTimeout(() => setPop((cur) => (cur === i ? null : cur)), 560);
  };

  return (
    <div
      ref={ref}
      className="kugel__stage"
      role="img"
      aria-label={t("site.menschen.kugel")}
    >
      <div className="kugel__disc">
        {mitteKnoten}
        {kreise.map((c, i) => (
          <span
            key={i}
            className={`kugel__c${armed && !entered ? " kugel__c--scatter" : ""}${pop === i ? " kugel__c--pop" : ""}${ziehen ? " kugel__c--zieh" : ""}${zug?.i === i ? " is-zug" : ""}${blitz.includes(i) ? " is-blitz" : ""}`}
            style={
              {
                left: `${c.tx}%`,
                top: `${c.ty}%`,
                width: `calc(${c.d}px * var(--kd, 1))`,
                height: `calc(${c.d}px * var(--kd, 1))`,
                opacity: c.to,
                zIndex: zug?.i === i ? 999 : ebene[i] ?? c.zi,
                "--z": zug?.i === i ? 999 : ebene[i] ?? c.zi,
                translate: !ziehen && off[i] ? `${off[i].x}px ${off[i].y}px` : undefined,
                transitionDelay: entered && (!ziehen || luecke) ? `${c.dly}s` : "0s",
                "--scx": `${c.scx}px`,
                "--dx": Math.round((50 - c.tx) * 10) / 10,
                "--dy": Math.round((50 - c.ty) * 10) / 10,
                "--scy": `${c.scy}px`,
                "--so": c.so,
                "--to": c.to,
              } as React.CSSProperties
            }
            onClick={() => onPop(i)}
            ref={(el) => { els.current[i] = el; }}
            onPointerDown={(e) => greifen(i, e)}
            onPointerMove={bewegen}
            onPointerUp={loslassen}
            onPointerCancel={() => setZug(null)}
          >
            <span className="kugel__img">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={bilder ? bilder[(c.bild - 1) % bilder.length] : `/kugel/p${String(c.bild).padStart(2, "0")}.webp`}
                draggable={false}
                alt=""
                width={192}
                height={192}
                loading="eager"
                decoding="async"
              />
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
