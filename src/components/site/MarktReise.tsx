"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import MarktFilm, { BetaSiegel } from "@/components/site/MarktFilm";

/**
 * Marktplatz als eine einzige Kamerafahrt (Stefan, 27.12.2026, 12:59 und 14:29: „der ganze Bildschirm, richtig neuartig"). Zwei Ebenen:
 *  1. Die Texte liegen im normalen Fluss und laufen 1:1 mit dem Finger, der Browser schiebt sie selbst.
 *  2. Dahinter steht eine Bühne über den ganzen Bildschirm (sticky), jede Szene wächst aus der vorigen heraus:
 *     über dem 3D-Viertel → Tauchflug ins Haus → der Raum richtet sich ein, Uhr, Licht und Preis laufen mit → der Auftrag fliegt ins Haus
 *     → die Kamera steigt wieder über das Viertel → Leute auf den Dächern melden sich → Flug durch die Gesichter → eines wird bildfüllend
 *     → sein dritter Stern öffnet sich als Fenster ins letzte Bild.
 * Das Viertel ist gerendert (scripts/viertel.py, Blender) und liegt als Bildfolge in public/media/viertel. Gezeichnet wird immer das nächste
 * geladene Bild, die Größe wird dazwischen ausgeglichen, damit der Zoom nicht ruckelt.
 * Nichts läuft von allein ab: alles hängt am Scrollweg q (gemessen in Bildschirmhöhen) und läuft rückwärts genauso.
 * Wer weniger Bewegung eingestellt hat, bekommt die ruhige Fassung (MarktFilm).
 */
const Z = {
  tauch: [0.02, 1.0], bau: [0.98, 1.42], uhr: [1.42, 1.84], karteDa: [0.86, 1.2], druck: 1.98, kartWeg: [2.08, 2.44], raus: [2.1, 2.92],
  leute: 2.62, flug: [3.12, 4.32], gross: [3.84, 4.56], profil: [4.42, 4.82], zusage: 5.22, stern: [5.52, 6.28], sterne: [6.22, 6.78], ende: 7.0,
} as const;
/** Wann ein Text ruht (a) und wie lange er stehen bleibt (h). */
const TEXT = [{ a: 1.04, h: 1.0 }, { a: 2.84, h: 0.66 }, { a: 4.62, h: 0.86 }, { a: 6.34, h: 0.66 }];
/** Leute auf den Dächern: Bild, Ort im letzten Bild der Folge (0 bis 1), z = wann man an ihnen vorbeifliegt, Zeichen an der Kachel. */
const LEUTE: [string, number, number, number, string?][] = [
  ["p22", 0.383, 0.588, 1.2, "ruf"], ["p07", 0.662, 0.579, 1.32, "geld"], ["p19", 0.567, 0.524, 1.5, "ruf"], ["p04", 0.168, 0.488, 1.62, "ruf"],
  ["p20", 0.764, 0.444, 1.74], ["p17", 0.324, 0.469, 1.88, "geld"], ["p16", 0.259, 0.354, 2.08, "ruf"], ["p03", 0.675, 0.296, 2.22, "ruf"],
  ["p14", 0.817, 0.324, 2.4], ["p13", 0.448, 0.276, 2.56, "geld"], ["p21", 0.607, 0.179, 2.75, "ruf"],
];
/** Zweite Reihe aus der Tiefe: x und y in halben Bildschirmen. */
const FERNE: [string, number, number, number, string?][] = [
  ["p12", -0.74, -0.42, 3.2, "ruf"], ["p15", 0.66, -0.66, 3.55, "geld"], ["p23", -0.6, 0.14, 3.85], ["p02", 0.72, 0.06, 4.15, "ruf"], ["p11", -0.5, -0.8, 4.45, "ruf"], ["p06", 0.46, -0.5, 4.8],
];
/** Preisschilder über dem Viertel im Auftakt. */
const SCHILD: [string, number, number][] = [["72 €", 0.567, 0.524], ["56 €", 0.259, 0.354], ["190 €", 0.764, 0.444], ["84 €", 0.383, 0.588], ["64 €", 0.607, 0.179]];
const ZIEL = 5.35; // hier wartet das Gesicht, das bildfüllend wird
const KAMERA = 4.42;
const FOLGE = "/media/viertel/";
const BILDER = [...Array.from({ length: 34 }, (_, i) => `c${i}`), ...Array.from({ length: 8 }, (_, i) => `o${i}`), ...Array.from({ length: 26 }, (_, i) => `a${i}`), ...Array.from({ length: 15 }, (_, i) => `b${i}`)];
const PX = 1200; // Leinwand; die Bilder haben 800, die beiden Ruhepunkte liegen zusätzlich mit 1400 vor
const SCHARF = ["c33", "b14"];

const klemm = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const teil = (q: number, a: number, b: number) => klemm((q - a) / (b - a));
const weich = (t: number) => t * t * (3 - 2 * t);
const misch = (a: number, b: number, t: number) => a + (b - a) * t;
/** Wachstum mit gleichbleibendem Tempo fürs Auge: jede Strecke verdoppelt gleich oft. */
const wachs = (a: number, b: number, t: number) => a * Math.pow(b / a, t);
const feder = (t: number) => 1 + 2.5 * Math.pow(t - 1, 3) + 1.5 * Math.pow(t - 1, 2);
/** Wie viele Meter das Bild zeigt: 7,3 im Raum, 62 über dem Viertel (dieselbe Kurve wie im Render-Skript). */
const breite = (x: number) => 7.3 * Math.pow(62 / 7.3, weich(x));

/** Ein Stern mit runden Spitzen als Polygon, Mittelpunkt 0/0, Radius 1. */
const STERN = (() => {
  const roh = Array.from({ length: 10 }, (_, i) => { const w = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.5 : 1; return [Math.cos(w) * r, Math.sin(w) * r]; });
  const aus: number[][] = [];
  roh.forEach((p, i) => {
    const v = roh[(i + 9) % 10], n = roh[(i + 1) % 10], k = i % 2 ? 0.12 : 0.26;
    const s = [misch(p[0], v[0], k), misch(p[1], v[1], k)], e = [misch(p[0], n[0], k), misch(p[1], n[1], k)];
    for (let j = 0; j <= 6; j++) { const t = j / 6, u = 1 - t; aus.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]); }
  });
  return aus;
})();
const sternWeg = (x: number, y: number, r: number, dreh: number) => {
  const c = Math.cos(dreh) * r, s = Math.sin(dreh) * r;
  return `polygon(${STERN.map(([a, b]) => `${(x + a * c - b * s).toFixed(1)}px ${(y + a * s + b * c).toFixed(1)}px`).join(",")})`;
};

const Glocke = () => <svg viewBox="0 0 24 24" aria-hidden><path d="M6 10a6 6 0 1 1 12 0c0 4.6 1.8 6 1.8 6H4.2S6 14.6 6 10zM10 19.5a2.2 2.2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const Stern = () => <svg viewBox="0 0 24 24" aria-hidden><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.2 1.2-6.5L2.5 9.5l6.6-.9z" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>;
const Haken = () => <svg viewBox="0 0 16 16" aria-hidden><path d="M3 8.6l3.3 3.3L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

function Reise() {
  const { t } = useT();
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const f = <T extends HTMLElement = HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const buehne = f(".mz-buehne"), auftakt = f(".mz-auftakt"), blau = f(".mz-blauwelt"), dreid = f(".mz-3d"), leinwand = f<HTMLCanvasElement & HTMLElement>(".mz-3d canvas"), stift = leinwand.getContext("2d")!;
    const karte = f(".mz-karte"), geld = f(".mz-geld"), zeit = f(".mz-zeitraum"), zeitText = zeit.textContent || "", schilder = f(".mz-schilder");
    const l2 = f(".mz-l2"), vorn = f(".mz-vorn"), muster = f(".mz-muster"), l3 = f(".mz-l3"), innen3 = f(".mz-in3"), kraft = f<HTMLImageElement>(".mz-kraft img"), profil = f(".mz-profil");
    const l4 = f(".mz-l4"), innen4 = f(".mz-in4"), blau4 = f(".mz-blau"), grosse = f(".mz-sterne");
    const ringe = Array.from(el.querySelectorAll<HTMLElement>(".mz-ring")), koepfe = Array.from(el.querySelectorAll<HTMLElement>(".mz-kopf"));
    const texte = Array.from(el.querySelectorAll<HTMLElement>(".mz-t")), drei = profil.querySelectorAll<HTMLElement>(".mz-st i")[2];
    const root = document.documentElement;
    const maus = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    let raf = 0, ist = NaN, W = 0, H = 0, B = 0;
    const stand = { kopf: "", oben: "" };
    let kopf = { x: 0, y: 0, w: 0 }, st3 = { x: 0, y: 0, r: 8 }, vp = { x: 0, y: 0 };
    let P = [{ x: 0, y: 0, s: 1 }, { x: 0, y: 0, s: 1 }, { x: 0, y: 0, s: 1 }], MAX = 1, gemalt = "";

    // ── Bildfolge: erst grob, dann fein. Auf Sparverbindungen bleibt es bei der groben Stufe.
    const vorrat = new Map<string, HTMLImageElement>();
    let zu = false;
    const hole = (n: string) => new Promise<void>((ok) => {
      if (vorrat.has(n)) return ok();
      const b = new Image(); b.decoding = "async"; b.src = `${FOLGE}${n}.webp?v=2`;
      b.onload = () => { vorrat.set(n, b); gemalt = ""; on(); ok(); }; b.onerror = () => ok();
    });
    const lade = async () => {
      const spar = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
      await hole("c33"); if (!spar) void hole(`${SCHARF[0]}-hd`);
      for (const stufe of spar ? [6, 3] : [6, 3, 1]) {
        const liste = BILDER.filter((n) => Number(n.slice(1)) % stufe === 0 && !vorrat.has(n));
        for (let i = 0; i < liste.length && !zu; i += 6) await Promise.all(liste.slice(i, i + 6).map(hole));
        if (stufe === 3 && !spar && !zu) void hole(`${SCHARF[1]}-hd`);
      }
    };
    const male = (art: string, i: number, m: number) => {
      // nächstes geladenes Bild derselben Reihe
      const max = art === "c" ? 33 : art === "o" ? 7 : art === "a" ? 25 : 14, soll = Math.max(0, Math.min(max, Math.round(i)));
      let n = -1;
      for (let d = 0; d <= max && n < 0; d++) { if (vorrat.has(art + (soll - d))) n = soll - d; else if (vorrat.has(art + (soll + d))) n = soll + d; }
      if (n < 0) return;
      const eigen = art === "c" ? breite(n / 33) : art === "o" ? breite((8 - n) / 33) : m, k = eigen / m, key = `${art}${n}/${k.toFixed(3)}`;
      if (key === gemalt) return;
      gemalt = key;
      stift.setTransform(1, 0, 0, 1, 0, 0); stift.clearRect(0, 0, PX, PX); stift.imageSmoothingQuality = "high";
      stift.drawImage((Math.abs(k - 1) < 0.02 && vorrat.get(`${art}${n}-hd`)) || vorrat.get(art + n)!, (PX - PX * k) / 2, (PX - PX * k) / 2, PX * k, PX * k);
      if (!dreid.classList.contains("ist-da")) dreid.classList.add("ist-da");
    };

    const zeig = (e: HTMLElement, da: boolean) => { const v = da ? "visible" : "hidden"; if (e.style.visibility !== v) e.style.visibility = v; };
    /** Ganze Ebenen mit eigenen sichtbaren Kindern: weg heißt weg, sonst bleiben einzelne Köpfe stehen. */
    const ebene = (e: HTMLElement, da: boolean) => { const v = da ? "block" : "none"; if (e.style.display !== v) e.style.display = v; };
    const fenster = (e: HTMLElement, x: number, y: number, w: number, h: number, r: number, voll: boolean) => {
      e.style.clipPath = voll ? "none" : `inset(${(y - h / 2).toFixed(1)}px ${(W - x - w / 2).toFixed(1)}px ${(H - y - h / 2).toFixed(1)}px ${(x - w / 2).toFixed(1)}px round ${r.toFixed(1)}px)`;
    };

    const zeichne = (q: number) => {
      const rein = teil(q, Z.tauch[0], Z.tauch[1]), re = weich(rein), hoch = teil(q, Z.raus[0], Z.raus[1]), he = weich(hoch);
      const gross = teil(q, Z.gross[0], Z.gross[1]), ge = weich(gross), cam = teil(q, Z.flug[0], Z.flug[1]) * KAMERA;
      // ── 0 und 1: Viertel, Tauchflug, Raum, wieder hinauf.
      const weg3 = teil(cam, 0.5, 2.3);
      zeig(dreid, weg3 < 1); zeig(blau, hoch < 0.7);
      if (weg3 < 1) {
        if (hoch > 0) male("c", hoch * 33, breite(hoch));
        else if (rein < 1) { const x = 1 - rein; if (x * 33 >= 8.5) male("c", x * 33, breite(x)); else male("o", 8 - x * 33, breite(x)); }
        else if (q < Z.uhr[0]) male("a", teil(q, Z.bau[0], Z.bau[1]) * 25, 7.3);
        else male("b", teil(q, Z.uhr[0], Z.uhr[1]) * 14, 7.3);
        const A = hoch > 0 ? P[1] : P[0], Bz = hoch > 0 ? P[2] : P[1], e = hoch > 0 ? he : re;
        const x = misch(A.x, Bz.x, e), y = misch(A.y, Bz.y, e), s = misch(A.s, Bz.s, e) * (1 + cam * 0.5);
        dreid.style.transform = `translate3d(${(x - MAX / 2).toFixed(1)}px, ${(y - MAX / 2).toFixed(1)}px, 0) scale(${(s / MAX).toFixed(4)})`;
        dreid.style.opacity = (1 - weg3).toFixed(3);
        blau.style.opacity = (1 - teil(hoch, 0.12, 0.66)).toFixed(3);
        const nah = breite(1) / breite(1 - rein);
        zeig(schilder, nah < 2.6 && hoch === 0);
        if (nah < 2.6 && hoch === 0) {
          schilder.style.opacity = (1 - teil(nah, 1.12, 1.9)).toFixed(3);
          Array.from(schilder.children).forEach((c, i) => { const [, sx, sy] = SCHILD[i]; (c as HTMLElement).style.transform = `translate3d(${(x + (sx - 0.5) * s * nah).toFixed(1)}px, ${(y + (sy - 0.5) * s * nah).toFixed(1)}px, 0)`; });
        }
      }
      const weg = teil(q, Z.kartWeg[0], Z.kartWeg[1]), we = weich(weg), da1 = q > Z.karteDa[0] && weg < 1;
      zeig(karte, da1);
      if (da1) {
        const kd = weich(teil(q, Z.karteDa[0], Z.karteDa[1])), druck = 1 - 0.05 * Math.max(0, 1 - Math.abs(q - Z.druck) / 0.07);
        const kx = (P[1].x - karte.offsetLeft - karte.offsetWidth / 2) * we, ky = (P[1].y + P[1].s * 0.1 - karte.offsetTop - karte.offsetHeight / 2) * we;
        karte.style.transform = `translate3d(${(kx + (1 - kd) * W * 0.9).toFixed(1)}px, ${ky.toFixed(1)}px, 0) rotateX(${(we * -30).toFixed(2)}deg) rotateY(${((1 - kd) * -58).toFixed(2)}deg) rotateZ(${((1 - kd) * 7 + we * 14).toFixed(2)}deg) scale(${(druck * wachs(1, 0.07, we)).toFixed(4)})`;
        karte.style.opacity = Math.min(1, (1 - weg) * 3).toFixed(3);
        const uhr = weich(teil(q, Z.uhr[0], Z.uhr[1]));
        karte.style.setProperty("--n", teil(q, 1.3, 1.42).toFixed(3)); karte.style.setProperty("--w", teil(q, 1.4, 1.48).toFixed(3)); karte.style.setProperty("--g", teil(q, 1.46, 1.52).toFixed(3)); karte.style.setProperty("--u", teil(q, 1.84, 1.92).toFixed(3));
        const euro = `${Math.round(72 * uhr)} €`; if (geld.textContent !== euro) geld.textContent = euro;
        const min = Math.round((uhr * 120) / 5) * 5, wann = zeitText.replace("08:00", `0${6 + Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`); if (zeit.textContent !== wann) zeit.textContent = wann;
        karte.classList.toggle("ist-los", q > Z.druck);
      }
      // ── 2: Flug durch die Gesichter. Die Nachricht läuft als Welle voraus.
      ebene(l2, hoch > 0 && gross < 1); ebene(vorn, hoch > 0 && gross < 1);
      if (hoch > 0 && gross < 1) {
        vorn.style.setProperty("--k", teil(hoch, 0.34, 0.56).toFixed(3));
        muster.style.transform = `rotate(${(q * 16).toFixed(2)}deg) scale(${(1.7 + cam * 0.24).toFixed(3)})`;
        ringe.forEach((r, i) => {
          const roh = (q - Z.leute + 0.12) * 1.5 - i / ringe.length, p = roh < 0 ? 0 : roh % 1, flach = misch(0.6, 1, teil(cam, 0, 1.6));
          const sc = wachs(0.12, 4.4, p);
          r.style.transform = `translate3d(${vp.x}px, ${vp.y}px, 0) scale(${sc.toFixed(3)}, ${(sc * flach).toFixed(3)})`;
          r.style.opacity = roh < 0 ? "0" : (Math.min(1, p * 5) * (1 - p) * (1 - gross)).toFixed(3);
        });
        koepfe.forEach((k, i) => {
          // Erst sitzt jede Kachel über ihrem Haus, dann fliegt die Kamera an ihr vorbei.
          const fern = i >= LEUTE.length, [, ox, oy, z] = fern ? FERNE[i - LEUTE.length] : LEUTE[i], d = z - cam, s = d > 0.05 ? 0.92 / d : 99;
          const an = fern ? teil(s, 0.2, 0.36) * teil(cam, 0.5, 1.2) : teil(q, Z.leute + i * 0.022, Z.leute + 0.12 + i * 0.022), da = an > 0 && s < 4.4;
          zeig(k, da);
          if (!da) return;
          const f = fern ? s : s / (0.92 / z), px = vp.x + (fern ? ox * W * 0.5 : (ox - 0.5) * P[2].s) * f, py = vp.y + (fern ? oy * H * 0.36 : (oy - 0.5) * P[2].s) * f;
          k.style.transform = `translate3d(${px.toFixed(1)}px, ${(py - (fern ? 0 : (1 - an) * 30)).toFixed(1)}px, 0) scale(${(s * (fern ? 1 : Math.max(0.01, feder(an)))).toFixed(4)})`;
          // Wo der Text steht, treten die Gesichter zurück.
          const text = W < 860 ? teil(py + B * s * 0.3, H * 0.62, H * 0.72) : px < W * 0.6 ? teil(py + B * s * 0.3, H * 0.52, H * 0.66) : 0;
          k.style.opacity = (Math.min(1, an * 2) * (1 - teil(s, 2.6, 4.2)) * (1 - text)).toFixed(3);
          k.style.zIndex = String(Math.round(s * 100));
          k.style.setProperty("--an", weich(fern ? teil(s, 0.4, 0.62) : teil(q, Z.leute + 0.14 + i * 0.024, Z.leute + 0.26 + i * 0.024)).toFixed(3));
        });
      }
      // ── 3: Ein Gesicht wartet in der Tiefe und füllt am Ende den ganzen Bildschirm.
      const sg = 0.92 / (ZIEL - cam), auf = teil(q, Z.stern[0], Z.stern[1]), ae = weich(auf);
      const da3 = q > Z.leute + 0.3 && auf < 1;
      zeig(l3, da3);
      if (da3) {
        const kl = B * Math.min(sg, 1.2), mx = misch(vp.x, W / 2, ge), my = misch(vp.y, H / 2, ge), w = wachs(kl, W, ge), h = wachs(kl, H, ge);
        fenster(l3, mx, my, w, h, misch(kl * 0.27, 44, Math.min(1, gross * 1.4)) * (1 - teil(gross, 0.86, 1)), gross >= 1);
        l3.style.opacity = teil(q, Z.leute + 0.3, Z.leute + 0.42).toFixed(3);
        const k = wachs(kl / (kopf.w * 1.9), 1, ge), zu = teil(q, Z.gross[1], Z.stern[1]);
        innen3.style.transformOrigin = `${kopf.x}px ${kopf.y}px`;
        innen3.style.transform = `translate3d(${((vp.x - kopf.x) * (1 - ge)).toFixed(1)}px, ${((vp.y - kopf.y) * (1 - ge) - zu * H * 0.03).toFixed(1)}px, 0) scale(${(k * (1 + zu * 0.07)).toFixed(4)})`;
        const pd = weich(teil(q, Z.profil[0], Z.profil[1])), pdr = 1 - 0.05 * Math.max(0, 1 - Math.abs(q - Z.zusage) / 0.07);
        profil.style.transform = `translate3d(${((1 - pd) * W * 0.8).toFixed(1)}px, 0, 0) rotateY(${((1 - pd) * -58).toFixed(2)}deg) rotateZ(${((1 - pd) * 7).toFixed(2)}deg) scale(${pdr.toFixed(4)})`;
        profil.style.setProperty("--s", (teil(q, Z.profil[1] - 0.06, Z.zusage - 0.12) * 5).toFixed(3));
        profil.classList.toggle("ist-ja", q > Z.zusage);
      }
      // ── 4: Der dritte Stern öffnet sich als Fenster.
      ebene(l4, auf > 0);
      if (auf > 0) {
        const r = wachs(st3.r, Math.hypot(W, H) * 1.16, ae), am = weich(teil(auf, 0.3, 1)), mx = misch(st3.x, W / 2, am), my = misch(st3.y, H / 2, am);
        l4.style.clipPath = auf >= 1 ? "none" : sternWeg(mx, my, r, (1 - ae) * -0.9);
        blau4.style.opacity = (1 - teil(auf, 0.12, 0.5)).toFixed(3);
        const nach = teil(q, Z.stern[0], Z.ende + 0.4);
        innen4.style.transform = `scale(${(1.36 - 0.32 * nach).toFixed(4)})`;
        grosse.style.setProperty("--s", (teil(q, Z.sterne[0], Z.sterne[1]) * 5).toFixed(3));
        zeig(grosse, auf > 0.6);
      }
      // ── Texte: der Browser schiebt sie, hier nur der Nachzug der Buchstaben und das Verblassen.
      auftakt.style.opacity = (1 - teil(q, 0.1, 0.36)).toFixed(3); zeig(auftakt, q < 0.36);
      texte.forEach((x, i) => {
        const { a, h } = TEXT[i];
        x.style.setProperty("--e", teil(q, a - 0.62, a - 0.02).toFixed(3));
        const sicht = i === 3 ? teil(q, 5.88, 6.12) : i === 1 ? teil(q, 2.28, 2.5) : 1;
        x.style.opacity = (sicht * (1 - teil(q, a + h + 0.03, a + h + 0.24))).toFixed(3);
      });
      // Kopfzeile und der Streifen hinter der Uhr nehmen die Farbe der Szene an.
      const hell = hoch > 0.4 && auf < 0.72;
      // Nur bei einem Wechsel anfassen: jede Änderung an <html> rechnet sonst die ganze Seite neu.
      const im = q > -0.05 && q < Z.ende + 0.96, kopfArt = !im ? "" : hell ? "klar" : "weiss";
      const oben = !im ? "" : hoch < 0.4 ? (W < 860 ? "#5c9fec" : "#9ac3f5") : gross < 0.6 ? (W < 860 ? "#dfecfc" : "#dee9f3") : auf < 0.72 ? "#cfd2d1" : "#a7998a";
      if (kopfArt !== stand.kopf) { stand.kopf = kopfArt; if (kopfArt) root.dataset.kopf = kopfArt; else delete root.dataset.kopf; }
      if (oben !== stand.oben) { stand.oben = oben; if (oben) root.style.setProperty("--film-oben", oben); else root.style.removeProperty("--film-oben"); }
    };

    let zuletzt = NaN;
    const lauf = () => {
      raf = 0;
      const soll = -el.getBoundingClientRect().top / H;
      // Am Finger läuft alles ohne Verzug. Nur Mausräder springen, dort gleitet die Kamera nach.
      if (!maus || Number.isNaN(ist)) ist = soll; else { ist += (soll - ist) * 0.17; if (Math.abs(soll - ist) < 0.0006) ist = soll; }
      // Auch wer weit am Film vorbei springt, bekommt den letzten Stand, sonst bliebe die Farbe des Films an der Seite hängen.
      const im = Math.max(-1.2, Math.min(Z.ende + 1.4, ist));
      if (im === ist || im !== zuletzt) { zuletzt = im; zeichne(im); }
      if (ist !== soll) raf = requestAnimationFrame(lauf);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(lauf); };
    const mass = () => {
      W = buehne.offsetWidth; H = buehne.offsetHeight; B = Math.min(W, H) * (W < 860 ? 0.3 : 0.2);
      const klein = W < 860, sv = auftakt.offsetHeight, oben = klein ? 6 : 34, kante = karte.offsetTop + (klein ? 34 : 44);
      // Niedrige Handys (iPhone SE): die Stadt samt Preisschild passt zwischen Kopfzeile und Überschrift.
      const texte = klein ? document.querySelector<HTMLElement>(".mz-auftakt .mf-beta") : null;
      const frei = texte ? texte.getBoundingClientRect().top - (texte.closest(".mz-auftakt")?.getBoundingClientRect().top ?? 0) : sv;
      const stadt = Math.min(W * 1.18, sv * 0.68, Math.max(200, (frei - 58) / 0.76));
      const s1 = Math.min(W * (klein ? 1.06 : 0.5), kante - oben), kmitte = karte.offsetLeft + karte.offsetWidth / 2;
      P = [
        klein ? { x: W * 0.5, y: Math.max(40 + stadt * 0.417, Math.min(sv * 0.3, frei - 18 - stadt * 0.325)), s: stadt } : { x: W * 0.745, y: H * 0.52, s: Math.min(H * 1.02, W * 0.56) },
        { x: kmitte, y: kante - s1 / 2, s: s1 },
        klein ? { x: W * 0.5, y: H * 0.37, s: Math.max(W * 1.22, H * 0.54) } : { x: W * 0.7, y: H * 0.47, s: Math.min(H * 1.08, W * 0.62) },
      ];
      MAX = Math.max(P[0].s, P[1].s, P[2].s); dreid.style.width = dreid.style.height = `${MAX}px`;
      vp = { x: P[2].x, y: P[2].y };
      // Gesicht auf dem großen Bild (Bild 1100 × 1650, Gesicht bei 418/500, 230 breit)
      const kb = kraft.parentElement!, ks = getComputedStyle(kraft).objectPosition.split(" ").map(parseFloat), kw = kb.offsetWidth, kh = kb.offsetHeight, ksk = Math.max(kw / 1100, kh / 1650);
      kopf = { x: kb.offsetLeft + (kw - 1100 * ksk) * (ks[0] / 100) + 418 * ksk, y: kb.offsetTop + (kh - 1650 * ksk) * (ks[1] / 100) + 500 * ksk, w: 230 * ksk };
      // Der dritte Stern im Profil, ohne die laufende Verschiebung der Karte gemessen.
      let x = 0, y = 0, n: HTMLElement | null = drei;
      while (n && n !== buehne) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent as HTMLElement | null; }
      st3 = { x: x + drei.offsetWidth / 2, y: y + drei.offsetHeight * 0.53, r: drei.offsetWidth * 0.46 };
      ist = NaN; on();
    };
    mass(); void lade();
    el.classList.add("ist-bereit");
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", mass);
    return () => { zu = true; window.removeEventListener("scroll", on); window.removeEventListener("resize", mass); if (raf) cancelAnimationFrame(raf); delete root.dataset.kopf; root.style.removeProperty("--film-oben"); };
  }, []);

  const wort = (s: string) => <span aria-hidden style={{ ["--n" as string]: Array.from(s).length }}>{Array.from(s).map((c, i) => <i key={i} style={{ ["--i" as string]: i }}>{c === " " ? "\u00a0" : c}</i>)}</span>;
  /* eslint-disable @next/next/no-img-element */
  return (
    <section className="mz" ref={ref} aria-label={t("site.mp.h")} style={{ height: `calc(${Z.ende + 1} * var(--mz-h))` }}>
      <div className="mz-buehne" aria-hidden>
        <div className="mz-l mz-l2">
          <div className="mz-muster" />
        </div>
        <div className="mz-blauwelt" />
        <div className="mz-3d"><i /><img src={`${FOLGE}c33.webp?v=2`} alt="" loading="eager" fetchPriority="high" /><canvas width={PX} height={PX} /></div>
        <div className="mz-schilder">{SCHILD.map(([p], i) => <span key={p}><em style={{ ["--i" as string]: i }}>{p}</em></span>)}</div>
        <div className="mz-l mz-l2 mz-vorn">
          {[0, 1, 2, 3].map((i) => <i key={i} className="mz-ring" />)}
          {[...LEUTE, ...FERNE].map(([k, , , , art]) => (
            <span key={k} className="mz-kopf"><img src={`/kugel/${k}.webp`} alt="" loading="lazy" />{art === "ruf" && <u><Glocke /></u>}{art === "geld" && <u className="ist-geld">72 €</u>}</span>
          ))}
        </div>
        <div className="mz-karte">
          <b><span>Praxis Dr. Sommer</span></b>
          <small><span className="mz-zeitraum">{t("site.mb.j1")}</span></small>
          <em className="mz-geld">72 €</em>
          <u>{t("site.mp.ab.s1")}</u>
        </div>
        <div className="mz-l mz-l3"><div className="mz-in3">
          <div className="mz-kraft"><img src="/photos/film/kraft-2.webp" alt="" loading="lazy" /></div>
        </div>
          <div className="mz-licht3" />
          <div className="mz-profil">
            <b>Anna</b><small>{t("site.mb.nah")} · 3 km</small>
            <span className="mz-st">{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ ["--i" as string]: i }}><Stern /></i>)}</span>
            <u><span>{t("site.mb.zusagen")}</span><Haken /></u>
          </div>
        </div>
        <div className="mz-l mz-l4">
          <div className="mz-in4"><img src="/photos/film/sterne.webp" alt="" loading="lazy" /></div><div className="mz-schleier" /><div className="mz-blau" />
          <div className="mz-sterne">{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ ["--i" as string]: i }}><Stern /></i>)}</div>
        </div>
      </div>

      <div className="mz-auftakt">
        <div className="mz-tx">
          <BetaSiegel />
          <h1><span>{t("site.mp.h")}</span> <span>{t("site.mp.hp")}</span></h1>
          <p>{t("site.mp.p")}</p>
          <div className="mz-acts">
            <Link prefetch={false} href="/register?von=marktplatz" className="mf-t is-voll">{t("site.mp.join")}</Link>
            <Link prefetch={false} href="/demo-start?as=free" className="mf-t">{t("site.mp.try")}</Link>
          </div>
        </div>
      </div>

      {TEXT.map(({ a, h }, i) => (
        <div key={i} className={`mz-bahn ist-${i + 1}`} style={{ top: `calc(${a} * var(--mz-h))`, height: `calc(${h} * var(--mz-h) + 100svh)` }}>
          <div className="mz-halt"><div className="mz-tx mz-t">
            <span className="mz-nr" aria-hidden>{i + 1}</span>
            <h2 aria-label={t(`site.mp.ab.s${i + 1}`)}>{wort(t(`site.mp.ab.s${i + 1}`))}</h2>
            <p>{t(`site.mp.ab.s${i + 1}p`)}</p>
          </div></div>
        </div>
      ))}
    </section>
  );
  /* eslint-enable @next/next/no-img-element */
}

export default function MarktReise() {
  const [ruhig, setRuhig] = useState(false);
  useEffect(() => { setRuhig(window.matchMedia("(prefers-reduced-motion: reduce)").matches); }, []);
  return ruhig ? <MarktFilm /> : <Reise />;
}
