"use client";

import { useEffect, useRef, type ReactNode } from "react";
import NeuApp, { type AppTexte } from "./NeuApp";
import { Tropfenbild, type Tropfen } from "@/lib/tropfen";
import s from "./neu.module.css";

/**
 * Der Kopf der Startseite: mehrere flüssige Tropfen, jeder in eigener Form (Stefan, 31.12.2026). Sechs davon tragen Bilder, zwei Perlen wandern dazwischen (Stefan, 31.12.2026: „mehr als 3 Bilder, vollkommen 3D"). Sie treiben, laufen ineinander, reißen wieder ab und zeigen im Wechsel
 * Bilder (Hand mit Handy, App, Dashboard, Team) oder Nellos Seide. Gemalt in lib/tropfen.ts, Bilder aus scripts/neu/tropfen-bilder.py.
 * Rechner (Stefan, 31.12.2026: „zusammen als ein Tropfen fusionieren und dann zack zum Container werden, im perfekten Moment"): Beim Scrollen fließen alle in den ersten, der große Tropfen fällt in den zweiten Abschnitt,
 * und in dem Augenblick, in dem er dort ankommt (ZACK), springt er mit einer Feder zum Behälter auf, kleine Spritzer fliegen weg, das Fenster schnellt nach vorn. Das Aufspringen hängt an der Zeit, nicht am Scrollen; wer zurückscrollt, sieht es rückwärts.
 * Im Fenster, am Handy im Telefonrahmen, steht die App selbst (NeuApp.tsx), kein Video und kein Bild: scharf in jeder Größe und zum Anklicken.
 * Am Handy überlappt nichts (Stefan, 30.12.2026): Die Tropfen stehen oben und scrollen mit hinaus, der Satz mit den Tasten bleibt unter der Kopfzeile stehen, erst darunter erscheint die Überschrift und dann öffnet sich der Behälter aus einem Tropfen. Danach scrollt alles normal weiter.
 * Ein Tropfen gibt unter der Maus nach; angetippt zeigt er sofort sein nächstes Bild.
 * [data-kugel] gibt den Platz im Kopf vor (die Bilder darin stehen nur ohne WebGL da), .traeger die Fläche des Behälters.
 */
const BILDER = "/media/neu/tropfen.webp?v=3", KLEIN = "/media/neu/tropfen-m.webp?v=3";
/** Felder in BILDER. SEIDE: kein Bild, nur Nellos Farben. */
const HAND = 0, HEUTE = 1, MANN = 2, TEAM = 3, APP = 4, GLAS = 5, HANDPLAN = 6, PLAN = 7, WAGEN = 8, APPTEAM = 9, HOTEL = 10, BUERO = 11, SEIDE = -1;

/** Ort und Größe in Teilen des halben Platzes: `r` am Rechner, `h` am Handy (dort darf es breiter liegen). Der erste wird zum Fenster. `nach`: Perle, die zwischen zwei Tropfen wandert. */
type Art = { r: [number, number, number]; h: [number, number, number]; form: [number, number, number, number]; unruhe: number; bilder: number[]; alle?: number; nach?: [number, number, number] };
const TROPFEN: Art[] = [
  { r: [0.58, -0.14, 0.41], h: [0.64, -0.16, 0.42], form: [1.04, 0.97, 0.22, 0.12], unruhe: 0.034, bilder: [HAND, HEUTE, SEIDE, PLAN], alle: 6.4 },
  { r: [-0.62, -0.46, 0.37], h: [-0.7, -0.38, 0.41], form: [0.98, 1.06, -0.12, 0.8], unruhe: 0.012, bilder: [MANN, GLAS, SEIDE], alle: 7.3 },
  { r: [-0.18, 0.62, 0.35], h: [-0.14, 0.58, 0.38], form: [1.2, 0.88, -0.2, 0.05], unruhe: 0.03, bilder: [TEAM, SEIDE, HANDPLAN], alle: 6.9 },
  { r: [0.03, -0.85, 0.23], h: [0.0, -0.76, 0.23], form: [1.06, 0.98, 0.2, 0.2], unruhe: 0.024, bilder: [HOTEL, SEIDE, APP], alle: 5.8 },
  { r: [0.74, 0.7, 0.27], h: [0.84, 0.62, 0.28], form: [0.9, 1.1, 0.24, 0.9], unruhe: 0.012, bilder: [WAGEN, APPTEAM, SEIDE], alle: 7.8 },
  { r: [-0.9, 0.31, 0.24], h: [-0.9, 0.43, 0.25], form: [1.08, 0.94, 0.4, 0.05], unruhe: 0.03, bilder: [BUERO, SEIDE], alle: 6.2 },
  { r: [0, 0, 0.085], h: [0, 0, 0.085], form: [1, 1, 0, 0.2], unruhe: 0, bilder: [SEIDE], nach: [0, 2, 17] },
  { r: [0, 0, 0.07], h: [0, 0, 0.07], form: [1, 1, 0, 0.2], unruhe: 0, bilder: [SEIDE], nach: [1, 3, 13] },
];
/** Der Fall eines Tropfens: Zeit, Rest des Wegs von oben, Breite, Länge. Er hängt am Rand, wird lang, reißt ab, fällt immer schneller und schwingt nach. */
const FALL = [[0, 1, 0.34, 0.3], [0.3, 0.93, 0.5, 0.56], [0.42, 0.84, 0.46, 0.82], [0.66, 0, 0.9, 1.12], [0.75, -0.02, 1.08, 0.92], [0.84, 0.01, 0.975, 1.03], [0.93, 0, 1.01, 0.992], [1, 0, 1, 1]];
const fallen = (p: number) => {
  if (p >= 1) return [0, 1, 1];
  const i = Math.max(1, FALL.findIndex((f) => f[0] > p)), a = FALL[i - 1], b = FALL[i];
  let x = Math.max(0, p - a[0]) / (b[0] - a[0]); x = i === 3 ? x * x : x * x * (3 - 2 * x);
  return [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * x);
};

/** Ab hier (Teil der Strecke) springt der Tropfen auf, darunter schließt er sich wieder. */
const ZACK = 0.46, ZU = 0.41;
/** Spritzer beim Aufspringen: Richtung, Weite, Größe. Es sind die kleinen Tropfen ab Platz 3. */
const SPRITZ = [[-2.5, 0.62, 0.075], [-0.72, 0.7, 0.085], [-1.75, 0.42, 0.05], [-2.95, 0.5, 0.055], [-0.2, 0.55, 0.06]];
const klemm = (x: number) => Math.max(0, Math.min(1, x));
const mix = (a: number, b: number, x: number) => a + (b - a) * x;
/** Weicher Verlauf von a nach b. */
const weich = (a: number, b: number, x: number) => { const y = klemm((x - a) / (b - a)); return y * y * y * (y * (y * 6 - 15) + 10); };

export default function Verwandlung({ children, aria, app, locale, titel }: { children: ReactNode; aria: string; app: AppTexte; locale: string; titel: [string, string] }) {
  const titelRef = useRef<HTMLHeadingElement>(null);
  const weg = useRef<HTMLDivElement>(null);
  const klebe = useRef<HTMLDivElement>(null);
  const buehne = useRef<HTMLDivElement>(null);
  const flaeche = useRef<HTMLCanvasElement>(null);
  const traeger = useRef<HTMLDivElement>(null);
  const tafel = useRef<HTMLDivElement>(null);
  const kopf = useRef<HTMLDivElement>(null);
  const fenster = useRef<HTMLDivElement>(null);
  const handy = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const W = weg.current!, S = klebe.current!, B = buehne.current!, cv = flaeche.current!, T = traeger.current!, F = tafel.current!, K = kopf.current!, U = titelRef.current!, A = fenster.current!, H = handy.current!;
    const kugel = W.querySelector<HTMLElement>("[data-kugel]")!;
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)");
    let glas = Tropfenbild.auf(cv);
    let aus = false, da = false, sichtbar = true, spielt: boolean | null = null, bild = 0, vorher = 0, zeit = 0, fort = -1, klein = false;
    let offen = 0, tempo = 0, zack = false, zackAb = -9, letzte = 0; // Feder des Aufspringens: Stand, Geschwindigkeit, Ziel, Beginn
    let guete = 1, langsam = 0; // wird das Bild zäh, malt die Fläche gröber
    let los = 1e9; // Zeit, zu der die Tropfen zu fallen beginnen
    const maus = { x: -1e4, y: -1e4 };
    const m = { b: 1, h: 1, kx: 0, ky: 0, r: 200, tx: 0, ty: 0, tb: 1, th: 1, fb: 1, ecke: 28 };
    /** Je Tropfen: was gerade zu sehen ist und wann es wechselt, dazu Ausweichen und Schwingen mit Trägheit. */
    const tr = TROPFEN.map((a, i) => ({ nr: 0, w: 0, wann: 3.4 + i * 1.9, ax: 0, ay: 0, vx: 0, vy: 0, q: 0, vq: 0, x: 0, y: 0, r: 0 }));

    /** Orte einmal messen, nicht bei jedem Bild. */
    const messen = () => {
      klein = H.offsetWidth > 0;
      m.b = klein ? cv.clientWidth : B.clientWidth; m.h = klein ? cv.clientHeight : B.clientHeight;
      const w0 = (klein ? S : W).getBoundingClientRect(), k = kugel.getBoundingClientRect();
      m.r = k.width / 2; m.kx = k.left - w0.left + m.r; m.ky = k.top - w0.top + m.r;
      m.tb = T.offsetWidth; m.th = T.offsetHeight; m.tx = T.offsetLeft + m.tb / 2; m.ty = T.offsetTop + m.th / 2;
      m.fb = klein ? H.offsetWidth : A.offsetWidth; spielt = null;
      m.ecke = parseFloat(getComputedStyle(T).borderTopLeftRadius) || 0;
      // Höchstens rund 4 Mio. Bildpunkte, damit es auf großen Schirmen flüssig bleibt.
      const d = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3.2e6 / (m.b * m.h))) * guete;
      const cw = Math.round(m.b * d), ch = Math.round(m.h * d);
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    };
    const stand = () => {
      if (klein) { // der Block klebt, sobald Nello oben hinaus ist; auf der Strecke danach öffnet sich der Behälter
        const strecke = W.offsetHeight - S.offsetHeight, p = klemm((-W.getBoundingClientRect().top + parseFloat(getComputedStyle(S).top)) / Math.max(1, strecke));
        return ruhig.matches ? 1 : klemm(p / 0.86);
      }
      const strecke = W.offsetHeight - B.offsetHeight;
      const p = strecke > 0 ? klemm(-W.getBoundingClientRect().top / strecke) : 0;
      // Nach zwei Dritteln der Strecke ist das Fenster ganz offen und bleibt im letzten Drittel stehen: mittig unter der Kopfzeile, alle vier Ecken des Behälters sichtbar (Stefan, 30.12.2026, 19 Uhr).
      return ruhig.matches ? (p < 0.3 ? 0 : 1) : klemm(p / 0.66);
    };

    /** Alle Tropfen für diesen Augenblick. v: wie weit sich am Rechner das Fenster geöffnet hat, dann laufen alle in den ersten. */
    const malen = (v: number, hx = 0, hy = 0, auf = 0, hoch = auf) => {
      const still = ruhig.matches, R = m.r, stand: Tropfen[] = []; let kern = R;
      const zug = klein || auf > 0 ? 0 : 0.12 * weich(0.24, ZACK, v); // im Fallen wird der Tropfen lang
      TROPFEN.forEach((a, i) => {
        const o = tr[i], p = klein ? a.h : a.r, ph = i * 2.4 + 0.6;
        const [rest, sx, sy] = still || a.nach ? [0, 1, 1] : fallen((zeit - los - [0.1, 0, 0.42, 0.3, 0.62, 0.74][i]) / 2.7);
        let x: number, y: number, r = p[2] * R * (1 + 0.014 * Math.sin(zeit * 0.9 + ph));
        if (a.nach) { // die Perle löst sich aus dem einen, treibt im Bogen hinüber und geht im anderen auf
          const [von, zu, dauer] = a.nach, s = 0.5 - 0.5 * Math.cos(Math.PI * 2 * ((zeit / dauer + 0.12) % 1)), k = s * s * (3 - 2 * s), A = tr[von], B = tr[zu], q = Math.sin(Math.PI * k) * R * 0.2;
          x = mix(A.x, B.x, k) + q; y = mix(A.y, B.y, k) - q * 0.4; r *= still ? 0 : weich(3, 5, zeit - los);
        } else {
          // langsames Treiben, weit genug, dass sich Nachbarn ab und zu berühren
          x = m.kx + (p[0] + 0.052 * Math.cos(zeit * 0.31 + ph) + 0.03 * Math.sin(zeit * 0.53 + ph * 2)) * R;
          y = m.ky + (p[1] + 0.06 * Math.sin(zeit * 0.37 + ph * 1.3) + 0.022 * Math.cos(zeit * 0.71 + ph)) * R;
        }
        x += o.ax; y += o.ay;
        if (i && v > 0) { const g = weich(0.008 * i, 0.19 + 0.014 * i, v), bogen = Math.sin(Math.PI * g) * R * (i % 2 ? -0.3 : 0.3); x = mix(x, hx, g) + bogen; y = mix(y, hy, g) - bogen * 0.4; r = mix(r, r * 0.4, g); }
        if (!i && v > 0) { x = hx; y = hy; r = kern = mix(r, R * 0.8, weich(0.03, 0.3, v)); }
        const flug = zeit - zackAb, sp = SPRITZ[i - 3];
        if (sp && zack && flug < 1.1) { // Spritzer: aus der Kante heraus, im Bogen nach unten, dabei immer kleiner
          const z = 1 - Math.exp(-flug * 4.2), cx = Math.cos(sp[0]), cy = Math.sin(sp[0]);
          x = hx + cx * mix(kern, m.tb * 0.46, Math.min(1, auf)) + cx * sp[1] * R * z; y = hy + cy * mix(kern, m.th * 0.5, Math.min(1, hoch)) + cy * sp[1] * R * z + 460 * flug * flug; r = R * sp[2] * 1.5 * klemm(1.15 - flug);
        } else if (sp && zack) r = 0;
        o.x = x; o.y = y - rest * (y + r * 1.3); o.r = r;
        const rund = i ? 1 : 1 - weich(0.05, 0.3, v), f = a.form, n = a.bilder.length;
        stand.push({ x: o.x, y: o.y, r, phase: ph, form: [mix(1, f[0], rund), mix(1, f[1], rund), f[2] * rund + 0.07 * Math.sin(zeit * 0.4 + ph) * rund, f[3] * rund], unruhe: (a.unruhe + 0.05 * Math.sin(Math.PI * o.w) + Math.min(0.05, Math.abs(o.q) * 0.2)) * rund,
          sx: sx * (1 + o.q) * (i ? 1 : 1 - zug), sy: sy * (1 - o.q) * (i ? 1 : 1 + zug * 1.5), anteil: i ? 1 : 1 - weich(0.12, 0.3, v), jetzt: a.bilder[o.nr % n], danach: a.bilder[(o.nr + 1) % n], wechsel: o.w * o.w * (3 - 2 * o.w) });
      });
      glas!.malen(stand, m.b, m.h, 8 + zeit, R * (klein ? 0.07 : 0.06), [mix(kern, m.tb / 2, auf), mix(kern, m.th / 2, hoch), Math.min(mix(kern, m.ecke, klemm(auf)), mix(kern, m.th / 2, hoch)), klemm(auf * 9)], 1 - klemm(auf * 1.4));
    };
    /** Bilder wechseln, der Maus nachgeben, nachschwingen. */
    const leben = (dt: number) => {
      TROPFEN.forEach((a, i) => {
        const o = tr[i], n = a.bilder.length;
        if (n > 1 && zeit - los > o.wann && o.w === 0) o.w = 1e-4;
        if (o.w > 0) { o.w += dt / 1.9; if (o.w >= 1) { o.w = 0; o.nr = (o.nr + 1) % n; o.wann = zeit - los + (a.bilder[o.nr] === SEIDE ? 0.5 : 1) * a.alle!; } }
        const dx = maus.x - o.x, dy = maus.y - o.y, l = Math.hypot(dx, dy) || 1, nah = klemm(1.5 - l / Math.max(1, o.r)); // unter der Maus zieht es ihn ein Stück hin
        o.vx += (dx * 0.16 * nah - o.ax) * 26 * dt; o.vy += (dy * 0.16 * nah - o.ay) * 26 * dt; const b = Math.exp(-dt * 5); o.vx *= b; o.vy *= b; o.ax += o.vx * dt; o.ay += o.vy * dt;
        const ziel = klemm(Math.abs(o.vx) / 500) * 0.12 - klemm(Math.abs(o.vy) / 500) * 0.12; o.vq += ((ziel - o.q) * 90 - o.vq * 5) * dt; o.q += o.vq * dt;
      });
    };

    /** Handy: Nello bleibt oben ein Tropfen. Unter dem Satz blendet erst die Überschrift ein, dann geht der Behälter aus einem kleinen Tropfen auf. */
    const zeichnenHandy = (v: number) => {
      const to = weich(0, 0.36, v), auf = weich(0.14, 1, v), b = F.offsetWidth, h = F.offsetHeight;
      K.style.opacity = cv.style.opacity = T.style.opacity = ""; W.style.setProperty("--himmel", "1");
      U.style.opacity = String(to); U.style.transform = `translate3d(0,${(1 - to) * 22}px,0)`;
      const d = 54, seite = ((b - d) / 2) * (1 - auf), unten = (h - d) * (1 - auf);
      F.style.opacity = String(weich(0.12, 0.26, v)); F.style.transform = "";
      F.style.clipPath = auf < 1 ? `inset(0px ${seite}px ${unten}px round ${mix(d / 2, 24, auf)}px)` : "";
      H.style.transform = `translate3d(0,${(1 - auf) * 60}px,0) scale(${mix(0.86, 1, auf)})`;
      const soll = v > 0.9 && sichtbar;
      if (soll !== spielt) { spielt = soll; A.inert = true; H.inert = !soll; H.dispatchEvent(new CustomEvent("neu-an", { detail: soll })); }
      if (!da || !glas || cv.getBoundingClientRect().bottom < 0) return;
      malen(0);
    };

    const zeichnen = (v: number) => {
      if (klein) { zeichnenHandy(v); return; }
      F.style.clipPath = "";
      // Der Augenblick: über ZACK springt die Feder auf, unter ZU wieder zu.
      if (v >= ZACK && !zack) { zack = true; zackAb = zeit; tempo = Math.max(tempo, 3); } else if (v < ZU && zack) zack = false;
      if (ruhig.matches || fort < 0) { offen = v >= ZACK ? 1 : 0; tempo = 0; }
      const auf = Math.max(0, offen), hoch = Math.max(0, offen - Math.max(0, tempo) * 0.035), gross = klemm(auf), seit = zack ? zeit - zackAb : 9;
      const a = TROPFEN[0].r, frei = 1 - weich(0, 0.2, v), quer = weich(0.02, ZACK - 0.04, v), fall = klemm(v / ZACK), tief = zack ? 1 : 0.18 * weich(0, 0.5, fall) + 0.82 * fall * fall * fall * fall;
      const x = mix(m.kx + (a[0] + 0.052 * Math.cos(zeit * 0.31 + 0.6) * frei + 0.03 * Math.sin(zeit * 0.53 + 1.2) * frei) * m.r, m.tx, quer), y = mix(m.ky + (a[1] + 0.06 * Math.sin(zeit * 0.37 + 0.78) * frei + 0.022 * Math.cos(zeit * 0.71 + 0.6) * frei) * m.r - m.h * 0.05 * Math.sin(Math.PI * klemm(fall * 1.2)), m.ty, tief);
      K.style.opacity = String(1 - weich(0.02, 0.24, v)); // der Text ist weg, bevor Nello hinter ihn wandert
      // Das Fenster schnellt aus der Mitte des Behälters nach vorn, mit einem kleinen Überschwung.
      const vorn = Math.max(0, hoch * 1.06 - 0.06);
      F.style.opacity = String(klemm((auf - 0.25) / 0.4));
      F.style.transform = `perspective(1400px) translate3d(0,${(1 - vorn) * 40}px,0) rotateX(${(1 - Math.min(1, vorn)) * 24}deg) scale(${mix(0.55, 1, vorn)})`;
      // Steht das Fenster groß da, lässt es sich anklicken und die Vorführung läuft; vorher ist es für Maus und Tastatur nicht da.
      const soll = gross > 0.97 && sichtbar;
      if (soll !== spielt) {
        spielt = soll;
        for (const Z of [A, H]) { const an = soll && Z.offsetWidth > 0; Z.inert = !an; Z.dispatchEvent(new CustomEvent("neu-an", { detail: an })); if (!an) Z.dispatchEvent(new CustomEvent("neu-wahl", { detail: 0 })); }
      }
      // Der Behälter selbst ist grau: das Wasser gibt ihm die Form und klart dann auf.
      const klar = ruhig.matches ? gross : zack ? weich(0.3, 0.95, seit) : weich(0.5, 1, gross);
      T.style.opacity = String(klar * gross); cv.style.opacity = v > 0.01 ? String(1 - klar) : "";
      const to = weich(0.35, 1, gross); U.style.opacity = String(to); U.style.transform = `translate3d(0,${(1 - to) * 26}px,0)`;
      if (klar >= 1 && zack) return; // nichts mehr zu malen
      if (!da || !glas) return;
      if (v > 0.03) los = Math.min(los, zeit - 9); // wer schon scrollt, wartet nicht auf den Fall
      malen(v, x, y, auf, hoch);
    };

    const lauf = (jetzt: number) => {
      const dt = Math.min((jetzt - vorher) / 1000, 0.05);
      vorher = jetzt; zeit += dt;
      const f = 1 - Math.exp(-dt * 10), p = stand();
      fort = Math.abs(p - fort) < 0.0004 ? p : fort + (p - fort) * f;
      // Feder in festen kleinen Schritten, damit sie auf jedem Gerät gleich schwingt
      for (let z = dt; z > 0; z -= 1 / 240) { const h = Math.min(z, 1 / 240); tempo += ((zack ? 1 : 0) - offen) * (zack ? 210 : 260) * h - tempo * (zack ? 20 : 34) * h; offen += tempo * h; }
      if (!zack && offen < 0.002) offen = 0;
      // Zähe Bilder (unter rund 40 je Sekunde): zweimal gröber malen, dann reicht es.
      if (da && jetzt - letzte < 400) { langsam += ((jetzt - letzte > 25 ? 1 : 0) - langsam) * 0.03; if (langsam > 0.7 && guete > 0.5) { guete *= 0.75; langsam = 0; messen(); } }
      letzte = jetzt;
      leben(dt); zeichnen(fort);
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
      if (!glas) return;
      const img = new Image();
      img.onload = () => { if (aus || !glas) return; glas.bilder(img); da = true; if (los > 1e8) los = zeit + 0.15; W.dataset.da = "1"; zeichnen(Math.max(fort, 0)); };
      img.decoding = "async"; img.src = klein ? KLEIN : BILDER;
    };

    messen(); schalten(); laden();

    const groesse = new ResizeObserver(neu);
    groesse.observe(B); groesse.observe(W); groesse.observe(S);
    const blick = new IntersectionObserver(([e]) => { sichtbar = e.isIntersecting; schalten(); });
    blick.observe(W);
    const wo = (e: PointerEvent) => { const q = cv.getBoundingClientRect(); return [e.clientX - q.left, e.clientY - q.top]; };
    const zeigen = (e: PointerEvent) => { if (e.pointerType === "touch") return; const o = wo(e); maus.x = o[0]; maus.y = o[1]; }; // nicht als [maus.x, maus.y] = …: daraus macht der Verkleinerer beim Bauen ungültigen Code, die ganze Seite startet dann nicht
    // Antippen: der Tropfen federt und bringt sein nächstes Bild.
    const tippen = (e: PointerEvent) => {
      if ((e.target as Element).closest?.("a, button, input")) return;
      const [x, y] = wo(e), i = tr.findIndex((o, n) => !TROPFEN[n].nach && Math.hypot(x - o.x, y - o.y) < o.r);
      if (i >= 0 && da && fort < 0.03) { tr[i].vq += 1.5; tr[i].wann = 0; }
    };
    const rollen = () => { if (ruhig.matches) { fort = stand(); zeichnen(fort); } };
    const verloren = (e: Event) => { e.preventDefault(); da = false; delete W.dataset.da; };
    const zurueck = () => { glas = Tropfenbild.auf(cv); laden(); };
    window.addEventListener("pointermove", zeigen, { passive: true });
    window.addEventListener("pointerdown", tippen, { passive: true });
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
      window.removeEventListener("pointerdown", tippen);
      window.removeEventListener("scroll", rollen);
      document.removeEventListener("visibilitychange", schalten);
      ruhig.removeEventListener("change", schalten);
      cv.removeEventListener("webglcontextlost", verloren);
      cv.removeEventListener("webglcontextrestored", zurueck);
      glas?.weg();
    };
  }, []);

  return (
    <div ref={weg} className={s.weg}>
      {/* Derselbe hellblaue Himmel wie im Kopf der Unterseiten (Stefan, 30.12.2026); Regeln in styles/web-neu.css und hellblau.css. Liegt hinter Kugel und Text. */}
      <span className="hero-rauch" aria-hidden><i /><i /></span>
      <div ref={klebe} className={s.klebe}>
      <div ref={buehne} className={s.buehne}>
        <div ref={traeger} className={s.traeger} aria-hidden />
        <canvas ref={flaeche} className={s.flaeche} aria-hidden />
        <h2 ref={titelRef} className={s.fenstertitel}>{titel[0]}<br /><span>{titel[1]}</span></h2>
        <div ref={tafel} className={s.tafel}>
          <div ref={fenster} className={s.fenster} data-neu-fenster role="group" aria-label={aria} inert><NeuApp t={app} locale={locale} /></div>
          <div ref={handy} className={s.handy} data-neu-telefon role="group" aria-label={aria} inert><NeuApp t={app} locale={locale} form="handy" /></div>
        </div>
      </div>
      <div ref={kopf} className={s.oben}>{children}</div>
      </div>
    </div>
  );
}
