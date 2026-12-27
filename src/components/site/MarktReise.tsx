"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import MarktFilm, { BetaSiegel } from "@/components/site/MarktFilm";

/**
 * Marktplatz als eine einzige Kamerafahrt (Stefan, 27.12.2026, 12:59: „der ganze Bildschirm, dass man beim Scrollen wirklich
 * denkt, man scrollt auf der Website, richtig neuartig"). Zwei Ebenen:
 *  1. Die Texte liegen im normalen Fluss und laufen 1:1 mit dem Finger, der Browser schiebt sie selbst.
 *  2. Dahinter steht eine Bühne über den ganzen Bildschirm (sticky). Jede Szene wächst aus der vorigen heraus:
 *     Foto → das Licht im Handy wird zum Bildschirm → Auftrag baut sich auf und fliegt davon → Flug durch die Gesichter
 *     → ein Gesicht wird bildfüllend → sein dritter Stern öffnet sich als Fenster ins letzte Bild.
 * Nichts läuft von allein ab: alles hängt am Scrollweg q (gemessen in Bildschirmhöhen) und läuft rückwärts genauso.
 * Wer weniger Bewegung eingestellt hat, bekommt die ruhige Fassung (MarktFilm).
 */
const Z = {
  tor: [0.18, 0.94], karteDa: [0.78, 1.3], zeilen: 1.1, druck: 1.76, kartWeg: [1.94, 2.5],
  flug: [2.02, 4.0], gross: [3.46, 4.2], profil: [4.06, 4.46], zusage: 4.86, stern: [5.16, 5.92], sterne: [5.86, 6.42], ende: 6.66,
} as const;
/** Wann ein Text ruht (a) und wie lange er stehen bleibt (h). */
const TEXT = [{ a: 1.02, h: 0.86 }, { a: 2.72, h: 0.72 }, { a: 4.26, h: 0.86 }, { a: 5.98, h: 0.68 }];
/** Gesichter im Raum: x und y in halben Bildschirmen, z = wann man an ihnen vorbeifliegt. */
const RAUM: [string, number, number, number, string?][] = [
  ["p07", -0.62, -0.5, 1.0, "ruf"], ["p22", 0.66, -0.12, 1.25, "geld"], ["p16", 0.3, -0.72, 1.55], ["p04", -0.74, 0.1, 1.8, "geld"],
  ["p20", 0.78, -0.62, 2.1, "ruf"], ["p14", -0.34, -0.8, 2.35], ["p19", 0.56, 0.2, 2.6, "ruf"], ["p12", -0.8, -0.34, 2.85],
  ["p03", 0.36, -0.52, 3.15, "geld"], ["p17", -0.5, 0.22, 3.4, "ruf"], ["p21", 0.84, -0.2, 3.7], ["p13", -0.36, -0.56, 3.95, "ruf"],
  ["p15", 0.5, -0.86, 4.25], ["p23", -0.86, -0.08, 4.5, "geld"], ["p02", 0.62, 0.12, 4.75], ["p11", -0.6, -0.74, 5.0],
];
const ZIEL = 5.35; // hier wartet das Gesicht, das bildfüllend wird
const KAMERA = 4.42;

const klemm = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const teil = (q: number, a: number, b: number) => klemm((q - a) / (b - a));
const weich = (t: number) => t * t * (3 - 2 * t);
const misch = (a: number, b: number, t: number) => a + (b - a) * t;
/** Wachstum mit gleichbleibendem Tempo fürs Auge: jede Strecke verdoppelt gleich oft. */
const wachs = (a: number, b: number, t: number) => a * Math.pow(b / a, t);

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
    const buehne = f(".mz-buehne"), auftakt = f(".mz-auftakt"), foto0 = f<HTMLImageElement>(".mz-l0 img"), schein = f(".mz-schein"), l0 = f(".mz-l0");
    const l1 = f(".mz-l1"), welt1 = f(".mz-welt1"), chefin = f(".mz-chefin"), karte = f(".mz-karte"), geld = f(".mz-geld");
    const l2 = f(".mz-l2"), muster = f(".mz-muster"), l3 = f(".mz-l3"), innen3 = f(".mz-in3"), kraft = f<HTMLImageElement>(".mz-kraft img"), profil = f(".mz-profil");
    const l4 = f(".mz-l4"), innen4 = f(".mz-in4"), blau4 = f(".mz-blau"), grosse = f(".mz-sterne");
    const ringe = Array.from(el.querySelectorAll<HTMLElement>(".mz-ring")), koepfe = Array.from(el.querySelectorAll<HTMLElement>(".mz-kopf"));
    const texte = Array.from(el.querySelectorAll<HTMLElement>(".mz-t")), drei = profil.querySelectorAll<HTMLElement>(".mz-st i")[2];
    const root = document.documentElement;
    const maus = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    let raf = 0, ist = NaN, W = 0, H = 0, B = 0;
    const stand = { kopf: "", oben: "" };
    let handy = { x: 0, y: 0, w: 0, h: 0 }, kopf = { x: 0, y: 0, w: 0 }, st3 = { x: 0, y: 0, r: 8 }, vp = { x: 0, y: 0 };

    const zeig = (e: HTMLElement, da: boolean) => { const v = da ? "visible" : "hidden"; if (e.style.visibility !== v) e.style.visibility = v; };
    /** Ganze Ebenen mit eigenen sichtbaren Kindern: weg heißt weg, sonst bleiben einzelne Köpfe stehen. */
    const ebene = (e: HTMLElement, da: boolean) => { const v = da ? "block" : "none"; if (e.style.display !== v) e.style.display = v; };
    const fenster = (e: HTMLElement, x: number, y: number, w: number, h: number, r: number, voll: boolean) => {
      e.style.clipPath = voll ? "none" : `inset(${(y - h / 2).toFixed(1)}px ${(W - x - w / 2).toFixed(1)}px ${(H - y - h / 2).toFixed(1)}px ${(x - w / 2).toFixed(1)}px round ${r.toFixed(1)}px)`;
    };

    const zeichne = (q: number) => {
      const hoch = q * H;
      // ── 0: Foto. Es geht beim Scrollen mit nach oben, dabei fährt die Kamera auf das Handy zu.
      const tor = teil(q, Z.tor[0], Z.tor[1]), te = weich(tor);
      const ab = Math.min(hoch, H * 1.2) * 0.2;
      zeig(l0, tor < 1);
      if (tor < 1) {
        foto0.style.transformOrigin = `${handy.x}px ${handy.y}px`;
        foto0.style.transform = `translate3d(0, ${(-ab).toFixed(1)}px, 0) scale(${(1.02 + 0.12 * klemm(q / 0.3) + 1.5 * te).toFixed(4)})`;
        const an = teil(q, 0.02, 0.16);
        schein.style.opacity = (an * (1 - tor * 0.6)).toFixed(3);
        schein.style.transform = `translate3d(${handy.x.toFixed(1)}px, ${(handy.y - ab).toFixed(1)}px, 0) scale(${(0.35 + 0.5 * an + 1.6 * te).toFixed(3)})`;
      }
      // ── 1: Das Licht im Handy wird zum Bildschirm.
      const weg = teil(q, Z.kartWeg[0], Z.kartWeg[1]), we = weich(weg);
      zeig(l1, q > 0.1 && weg < 1);
      if (q > 0.1 && weg < 1) {
        l1.style.opacity = teil(q, 0.1, 0.18).toFixed(3);
        fenster(l1, misch(handy.x, W / 2, te), misch(handy.y - ab, H / 2, te), wachs(handy.w, W, te), wachs(handy.h, H, te), misch(handy.w * 0.18, 44, Math.min(1, tor * 1.4)) * (1 - teil(tor, 0.86, 1)), tor >= 1);
        welt1.style.opacity = (1 - teil(q, Z.kartWeg[0], Z.kartWeg[0] + 0.34)).toFixed(3);
        const raus = Math.max(0, q - (TEXT[0].a + TEXT[0].h)) * H * 0.34;
        chefin.style.transform = `translate3d(0, ${(-raus).toFixed(1)}px, 0) scale(${(1.3 - 0.27 * teil(q, 0.4, 1.94)).toFixed(4)})`;
        chefin.style.opacity = (weich(teil(q, 0.62, 1.0)) * (1 - teil(q, 1.98, 2.3))).toFixed(3);
        const kd = weich(teil(q, Z.karteDa[0], Z.karteDa[1])), druck = 1 - 0.05 * Math.max(0, 1 - Math.abs(q - Z.druck) / 0.07);
        const kx = (vp.x - karte.offsetLeft - karte.offsetWidth / 2) * we, ky = (vp.y - karte.offsetTop - karte.offsetHeight / 2) * we;
        karte.style.transform = `translate3d(${(kx + (1 - kd) * W * 0.9).toFixed(1)}px, ${ky.toFixed(1)}px, 0) rotateX(${(we * -30).toFixed(2)}deg) rotateY(${((1 - kd) * -58).toFixed(2)}deg) rotateZ(${((1 - kd) * 7 + we * 14).toFixed(2)}deg) scale(${(druck * wachs(1, 0.1, we)).toFixed(4)})`;
        karte.style.opacity = Math.min(1, (1 - weg) * 3).toFixed(3);
        karte.style.setProperty("--z", ((q - Z.zeilen) / 0.13).toFixed(3));
        const euro = `${Math.round(72 * weich(teil(q, Z.zeilen + 0.3, Z.zeilen + 0.56)))} €`;
        if (geld.textContent !== euro) geld.textContent = euro;
        karte.classList.toggle("ist-los", q > Z.druck);
      }
      // ── 2: Flug durch die Gesichter. Die Nachricht läuft als Welle voraus.
      const gross = teil(q, Z.gross[0], Z.gross[1]), ge = weich(gross);
      ebene(l2, q > Z.kartWeg[0] - 0.02 && gross < 1);
      const cam = teil(q, Z.flug[0], Z.flug[1]) * KAMERA;
      if (q > Z.kartWeg[0] - 0.02 && gross < 1) {
        muster.style.transform = `rotate(${(q * 16).toFixed(2)}deg) scale(${(1.8 + (q - 2) * 0.42).toFixed(3)})`;
        ringe.forEach((r, i) => {
          const roh = (q - 2.06) * 1.25 - i / ringe.length, p = roh < 0 ? 0 : roh % 1;
          r.style.transform = `translate3d(${vp.x}px, ${vp.y}px, 0) scale(${wachs(0.12, 4.4, p).toFixed(3)})`;
          r.style.opacity = roh < 0 ? "0" : (Math.min(1, p * 5) * (1 - p) * (1 - gross)).toFixed(3);
        });
        koepfe.forEach((k, i) => {
          const [, x, y, z] = RAUM[i], d = z - cam, s = d > 0.05 ? 0.92 / d : 99, da = s > 0.17 && s < 4.4;
          zeig(k, da);
          if (!da) return;
          k.style.transform = `translate3d(${(vp.x + x * W * 0.5 * s).toFixed(1)}px, ${(vp.y + y * H * 0.36 * s).toFixed(1)}px, 0) scale(${s.toFixed(4)})`;
          k.style.opacity = (teil(s, 0.17, 0.36) * (1 - teil(s, 2.6, 4.2))).toFixed(3);
          k.style.zIndex = String(Math.round(s * 100));
          k.style.setProperty("--an", weich(teil(s, 0.4, 0.62)).toFixed(3));
        });
      }
      // ── 3: Ein Gesicht wartet in der Tiefe und füllt am Ende den ganzen Bildschirm.
      const sg = 0.92 / (ZIEL - cam), auf = teil(q, Z.stern[0], Z.stern[1]), ae = weich(auf);
      zeig(l3, sg > 0.18 && q > 2.1 && auf < 1);
      if (sg > 0.18 && q > 2.1 && auf < 1) {
        const kl = B * Math.min(sg, 1.2), mx = misch(vp.x, W / 2, ge), my = misch(vp.y, H / 2, ge), w = wachs(kl, W, ge), h = wachs(kl, H, ge);
        fenster(l3, mx, my, w, h, misch(kl * 0.27, 44, Math.min(1, gross * 1.4)) * (1 - teil(gross, 0.86, 1)), gross >= 1);
        l3.style.opacity = teil(sg, 0.18, 0.34).toFixed(3);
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
      auftakt.style.opacity = (1 - teil(q, 0.46, 0.8)).toFixed(3);
      texte.forEach((x, i) => {
        const { a, h } = TEXT[i];
        x.style.setProperty("--e", teil(q, a - 0.62, a - 0.02).toFixed(3));
        const rein = i === 3 ? teil(q, 5.52, 5.76) : i === 1 ? teil(q, 2.1, 2.36) : 1;
        x.style.opacity = (rein * (1 - teil(q, a + h + 0.03, a + h + 0.24))).toFixed(3);
      });
      // Kopfzeile und der Streifen hinter der Uhr nehmen die Farbe der Szene an.
      const hell = q > 2.18 && auf < 0.72;
      // Nur bei einem Wechsel anfassen: jede Änderung an <html> rechnet sonst die ganze Seite neu.
      const im = q > -0.05 && q < Z.ende + 0.96, kopfArt = !im ? "" : hell ? "klar" : "weiss";
      const oben = !im ? "" : tor < 0.6 ? "#9ea19e" : q < 2.18 ? "#5aa5f3" : gross < 0.6 ? "#cfe5fc" : auf < 0.72 ? "#cfd2d1" : "#a7998a";
      if (kopfArt !== stand.kopf) { stand.kopf = kopfArt; if (kopfArt) root.dataset.kopf = kopfArt; else delete root.dataset.kopf; }
      if (oben !== stand.oben) { stand.oben = oben; if (oben) root.style.setProperty("--film-oben", oben); else root.style.removeProperty("--film-oben"); }
    };

    const lauf = () => {
      raf = 0;
      const soll = -el.getBoundingClientRect().top / H;
      // Am Finger läuft alles ohne Verzug. Nur Mausräder springen, dort gleitet die Kamera nach.
      if (!maus || Number.isNaN(ist)) ist = soll; else { ist += (soll - ist) * 0.17; if (Math.abs(soll - ist) < 0.0006) ist = soll; }
      if (ist > -1.2 && ist < Z.ende + 1.4) zeichne(ist);
      if (ist !== soll) raf = requestAnimationFrame(lauf);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(lauf); };
    const mass = () => {
      W = buehne.offsetWidth; H = buehne.offsetHeight; B = Math.min(W, H) * (W < 860 ? 0.3 : 0.2);
      const cs = getComputedStyle(foto0).objectPosition.split(" ").map(parseFloat), s = Math.max(W / 1344, H / 756);
      const px = (W - 1344 * s) * (cs[0] / 100), py = (H - 756 * s) * (cs[1] / 100);
      handy = { x: px + 644.5 * s, y: py + 412 * s, w: 45 * s, h: 40 * s };
      vp = W < 860 ? { x: W * 0.5, y: H * 0.36 } : { x: W * 0.66, y: H * 0.44 };
      // Gesicht auf dem großen Bild (Bild 1100 × 1650, Gesicht bei 418/500, 230 breit)
      const kb = kraft.parentElement!, ks = getComputedStyle(kraft).objectPosition.split(" ").map(parseFloat), kw = kb.offsetWidth, kh = kb.offsetHeight, ksk = Math.max(kw / 1100, kh / 1650);
      kopf = { x: kb.offsetLeft + (kw - 1100 * ksk) * (ks[0] / 100) + 418 * ksk, y: kb.offsetTop + (kh - 1650 * ksk) * (ks[1] / 100) + 500 * ksk, w: 230 * ksk };
      // Der dritte Stern im Profil, ohne die laufende Verschiebung der Karte gemessen.
      let x = 0, y = 0, n: HTMLElement | null = drei;
      while (n && n !== buehne) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent as HTMLElement | null; }
      st3 = { x: x + drei.offsetWidth / 2, y: y + drei.offsetHeight * 0.53, r: drei.offsetWidth * 0.46 };
      ist = NaN; on();
    };
    mass();
    el.classList.add("ist-bereit");
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", mass);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", mass); if (raf) cancelAnimationFrame(raf); delete root.dataset.kopf; root.style.removeProperty("--film-oben"); };
  }, []);

  const wort = (s: string) => <span aria-hidden style={{ ["--n" as string]: Array.from(s).length }}>{Array.from(s).map((c, i) => <i key={i} style={{ ["--i" as string]: i }}>{c === " " ? "\u00a0" : c}</i>)}</span>;
  /* eslint-disable @next/next/no-img-element */
  return (
    <section className="mz" ref={ref} aria-label={t("site.mp.h")} style={{ height: `calc(${Z.ende + 1} * var(--mz-h))` }}>
      <div className="mz-buehne" aria-hidden>
        <div className="mz-l mz-l0"><img src="/photos/film/start.webp" alt="" loading="eager" /><div className="mz-schleier" /><i className="mz-schein" /></div>
        <div className="mz-l mz-l2">
          <div className="mz-muster" />
          {[0, 1, 2, 3].map((i) => <i key={i} className="mz-ring" />)}
          {RAUM.map(([k, , , , art]) => (
            <span key={k} className="mz-kopf"><img src={`/kugel/${k}.webp`} alt="" loading="lazy" />{art === "ruf" && <u><Glocke /></u>}{art === "geld" && <u className="ist-geld">72 €</u>}</span>
          ))}
        </div>
        <div className="mz-l mz-l1">
          <div className="mz-welt1" />
          <div className="mz-chefin"><img src="/photos/film/betrieb.webp" alt="" loading="lazy" /></div>
          <div className="mz-karte">
            <span className="mz-kbild"><img src="/photos/k/praxis-raum-1.webp" alt="" loading="lazy" /></span>
            <b><span>Praxis Dr. Sommer</span></b>
            <small><span>{t("site.mb.j1")}</span></small>
            <em className="mz-geld">72 €</em>
            <u>{t("site.mp.ab.s1")}</u>
          </div>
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
          <h1><span>{t("site.mp.h")}</span> <span>{t("site.mp.hp")}</span></h1>
          <p>{t("site.mp.p")}</p>
          <div className="mz-acts">
            <Link href="/register?von=marktplatz" className="mf-t is-voll">{t("site.mp.join")}</Link>
            <Link href="/demo-start?as=free" className="mf-t">{t("site.mp.try")}</Link>
          </div>
        </div>
        <BetaSiegel />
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
