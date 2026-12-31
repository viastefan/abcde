"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import NeuApp, { type AppTexte } from "./NeuApp";
import { preload } from "react-dom";
import { Tropfenbild, type Tropfen } from "@/lib/tropfen";
import s from "./neu.module.css";

/**
 * Der Kopf der Startseite: viele flüssige Tropfen, jeder in der Form eines echten Wassertropfens (unten rund, oben spitz; Stefan, 31.12.2026), jeder eine Kugel, in der mehrere Bilder schweben (Stefan, 31.12.2026). Sieben tragen Bilder, drei Perlen aus Nellos Seide wandern dazwischen und verbinden sie.
 * Sie treiben, laufen ineinander, reißen wieder ab; die Bilder darin ziehen langsam weiter. Gemalt in lib/tropfen.ts, Bilder aus scripts/neu/tropfen-bilder.py.
 * Unter der Maus (Stefan, 31.12.2026: „eintauchen, bewegen, zusammenführen und dann fusionieren"): Die Tropfen kommen ihr entgegen und laufen zu einem großen zusammen, darin stehen mehrere Bilder. Geht die Maus weg, lösen sie sich wieder. Am Handy geschieht das von selbst ab und zu und beim Antippen.
 * Rechner, beim Scrollen (Stefan, 31.12.2026: „smooth, die Umwandlung ohne Bemerken", „alle 2D", „weiß statt grau"): Alle Tropfen werden flach und weiß, fließen in der Mitte zusammen und werden zum weißen Behälter, der sich danach zart in den Farben des Orbits färbt, während der Grund ganz zart grau wird. Kein Sprung, keine Feder, kein Kippen: alles hängt weich am Scrollen und läuft mit Trägheit nach.
 * Im Fenster steht die App selbst (NeuApp.tsx), kein Video und kein Bild. Am Handy stehen im Telefon die echten Bildschirme der iPhone-App (Stefan, 31.12.2026), sie blenden weich ein.
 * Am Handy überlappt nichts (Stefan, 30.12.2026): Die Tropfen stehen oben und scrollen mit hinaus, Satz, Überschrift und Behälter laufen beim Wischen ganz normal mit.
 * [data-kugel] gibt den Platz im Kopf vor (die Bilder darin stehen nur ohne WebGL da), .traeger die Fläche des Behälters.
 */
const BILDER = "/media/neu/tropfen.webp?v=8", KLEIN = "/media/neu/tropfen-m.webp?v=8";
/** Bildschirme der iPhone-App im Telefon: Aufnahmen aus dem Prüfstand der App (.github/workflows/ios.yml). */
const SCHIRME = ["schicht", "tag", "objekte"];
/** Felder in BILDER: vier Spalten, drei Reihen. */
const HAND = 0, HEUTE = 1, MANN = 2, TEAM = 3, APP = 4, GLAS = 5, HANDPLAN = 6, PLAN = 7, MITTEL = 8, APPTEAM = 9, ROSA = 10, BUERO = 11;
/** Mitte eines Feldes auf der Wand; jede zweite Spalte steht ein halbes Feld höher (wie in lib/tropfen.ts). */
const mitte = (f: number) => [(f % 4) + 0.5, Math.floor(f / 4) + 0.5 - 0.5 * (f % 2)];

/** Ort und Größe in Teilen des halben Platzes: `r` am Rechner, `h` am Handy (dort darf es breiter liegen). Der erste wird zum Behälter. `nach`: Perle, die zwischen zwei Tropfen wandert. */
type Art = { r: [number, number, number]; h: [number, number, number]; form: [number, number, number, number]; unruhe: number; bilder?: number[]; alle?: number; nach?: [number, number, number] };
const TROPFEN: Art[] = [
  { r: [0.58, -0.14, 0.41], h: [0.64, -0.16, 0.42], form: [1.03, 0.98, 0.18, 0.5], unruhe: 0.026, bilder: [HAND, TEAM, APP], alle: 6.4 },
  { r: [-0.62, -0.44, 0.37], h: [-0.7, -0.36, 0.41], form: [0.98, 1.05, -0.12, 0.66], unruhe: 0.012, bilder: [MANN, GLAS, HANDPLAN], alle: 7.3 },
  { r: [-0.18, 0.62, 0.35], h: [-0.14, 0.58, 0.38], form: [1.12, 0.92, -0.14, 0.44], unruhe: 0.024, bilder: [ROSA], alle: 6.9 },
  { r: [0.03, -0.82, 0.23], h: [0.0, -0.72, 0.23], form: [1.03, 1, 0.14, 0.56], unruhe: 0.018, bilder: [GLAS, APP, MITTEL], alle: 5.8 },
  { r: [0.74, 0.7, 0.27], h: [0.84, 0.62, 0.28], form: [0.93, 1.07, 0.2, 0.68], unruhe: 0.012, bilder: [TEAM, MITTEL, PLAN], alle: 7.8 },
  { r: [-0.92, 0.31, 0.24], h: [-0.9, 0.43, 0.25], form: [1.05, 0.96, 0.24, 0.48], unruhe: 0.024, bilder: [BUERO, HEUTE, MITTEL], alle: 6.2 },
  { r: [-0.09, -0.12, 0.2], h: [-0.06, -0.08, 0.2], form: [1.01, 1, 0.1, 0.5], unruhe: 0.016, bilder: [APPTEAM, MANN, PLAN], alle: 6.6 },
  { r: [0, 0, 0.085], h: [0, 0, 0.085], form: [1, 1, 0, 0.4], unruhe: 0, nach: [0, 2, 17] },
  { r: [0, 0, 0.075], h: [0, 0, 0.075], form: [1, 1, 0, 0.4], unruhe: 0, nach: [6, 1, 13] },
  { r: [0, 0, 0.07], h: [0, 0, 0.07], form: [1, 1, 0, 0.4], unruhe: 0, nach: [2, 4, 15] },
];
/** Der Fall eines Tropfens: Zeit, Rest des Wegs von oben, Breite, Länge. Er schießt lang und schmal ins Bild, wird immer schneller, staucht sich beim Aufkommen und schwingt nach (Stefan, 31.12.2026, morgens: „schneller, sonst wartet man zu lange"). */
const FALL = [[0, 1, 0.62, 1.2], [0.4, 0, 0.74, 1.34], [0.52, -0.035, 1.15, 0.84], [0.66, 0.014, 0.94, 1.07], [0.82, -0.004, 1.025, 0.98], [1, 0, 1, 1]], DAUER = 1.35, WARTET = [0.06, 0, 0.2, 0.12, 0.28, 0.32, 0.16];
const fallen = (p: number) => {
  if (p >= 1) return [0, 1, 1];
  const i = Math.max(1, FALL.findIndex((f) => f[0] > p)), a = FALL[i - 1], b = FALL[i];
  let x = Math.max(0, p - a[0]) / (b[0] - a[0]); x = i === 1 ? x * x : x * x * (3 - 2 * x);
  return [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * x);
};

const klemm = (x: number) => Math.max(0, Math.min(1, x));
const mix = (a: number, b: number, x: number) => a + (b - a) * x;
/** Weicher Verlauf von a nach b. */
const weich = (a: number, b: number, x: number) => { const y = klemm((x - a) / (b - a)); return y * y * y * (y * (y * 6 - 15) + 10); };
/** Flachere Kurve für die Verwandlung: in der Mitte nie viel schneller als an den Enden (Stefan, 31.12.2026: „ein bisschen zu schnell und hektisch, smoother curve“). */
const sanft = (a: number, b: number, x: number) => 0.5 - 0.5 * Math.cos(Math.PI * klemm((x - a) / (b - a)));
/** Höchstens so viel der Verwandlung je Sekunde, auch wenn jemand kräftig scrollt. */
const TEMPO = 0.92;

export default function Verwandlung({ children, aria, app, locale, titel, geraete }: { children: ReactNode; aria: string; app: AppTexte; locale: string; titel: [string, string]; geraete: [string, string] }) {
  preload(KLEIN, { as: "image", fetchPriority: "high" }); // schon mit dem HTML, damit die Bilder im Fallen klar werden
  const [ansicht, setAnsicht] = useState<"tisch" | "handy">("tisch");
  const wahl = useRef<HTMLDivElement>(null);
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
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)"), schmal = window.matchMedia("(max-width: 820px)");
    let glas = Tropfenbild.auf(cv);
    let aus = false, da = false, sichtbar = true, spielt: boolean | null = null, bild = 0, vorher = 0, zeit = 0, fort = -1, klein = false, offen = false, ton = -1;
    let eile = 0, letzte = 0; // Geschwindigkeit, mit der das Bild dem Scrollen nachläuft
    let drin = 0, selbst = 0; // seit wann die Maus über den Tropfen ist; bis wann sie von selbst zusammenlaufen
    const mitte0 = { x: 0, y: 0, r: 1 }; // Mitte und Radius des ersten Tropfens in der Verwandlung
    const herz = { x: 0, y: 0, an: false }; // Mitte des gemeinsamen Tropfens, folgt der Maus träge
    let guete = 1, langsam = 0; // wird das Bild zäh, malt die Fläche gröber
    let los = 0.05, seit = 0; // wann sie zu fallen beginnen (sofort, noch als blaues Wasser); seit wann die Bilder da sind, sie werden darin klar
    const maus = { x: -1e4, y: -1e4 };
    const m = { b: 1, h: 1, kx: 0, ky: 0, r: 200, tx: 0, ty: 0, tb: 1, th: 1, fb: 1, ecke: 28, fx: 0, fy: 0, fw: 1, fh: 1 };
    /** Je Tropfen: welches Bild in der Mitte steht und wann die Wand weiterzieht, wie weit er im gemeinsamen Tropfen ist (z, vz), dazu Ausweichen und Schwingen mit Trägheit. */
    const tr = TROPFEN.map((_, i) => ({ nr: 0, w: 0, wann: 3 + i * 1.5, ax: 0, ay: 0, vx: 0, vy: 0, q: 0, vq: 0, z: 0, vz: 0, x: 0, y: 0, r: 0 }));
    /** Wo der Tropfen auf der Bilderwand steht: gleitet auf kürzestem Weg vom einen Bild zum nächsten und treibt immer ein wenig. */
    const blickort = (a: Art, i: number) => {
      if (!a.bilder) return [0, 0];
      const o = tr[i], n = a.bilder.length, A = mitte(a.bilder[o.nr % n]), B = mitte(a.bilder[(o.nr + 1) % n]), w = weich(0, 1, o.w);
      const dx = ((B[0] - A[0] + 6) % 4) - 2, dy = ((B[1] - A[1] + 4.5) % 3) - 1.5;
      return [A[0] + dx * w + 0.13 * Math.sin(zeit * 0.23 + i * 2) - o.ax / Math.max(60, o.r) * 0.5, A[1] + dy * w + 0.1 * Math.cos(zeit * 0.19 + i * 3) - o.ay / Math.max(60, o.r) * 0.5];
    };

    /** Orte einmal messen, nicht bei jedem Bild. */
    const messen = () => {
      klein = schmal.matches;
      m.b = klein ? cv.clientWidth : B.clientWidth; m.h = klein ? cv.clientHeight : B.clientHeight;
      const w0 = (klein ? S : W).getBoundingClientRect(), k = kugel.getBoundingClientRect();
      m.r = k.width / 2; m.kx = k.left - w0.left + m.r; m.ky = k.top - w0.top + m.r;
      m.tb = T.offsetWidth; m.th = T.offsetHeight; m.tx = T.offsetLeft + m.tb / 2; m.ty = T.offsetTop + m.th / 2;
      m.fb = klein ? H.offsetWidth : A.offsetWidth; spielt = null; m.fx = F.offsetLeft; m.fy = F.offsetTop; m.fw = F.offsetWidth; m.fh = F.offsetHeight;
      m.ecke = parseFloat(getComputedStyle(T).borderTopLeftRadius) || 0;
      // So scharf wie der Bildschirm, höchstens rund 4 Mio. Bildpunkte, damit es auf großen Schirmen flüssig bleibt.
      const d = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(4.2e6 / (m.b * m.h))) * guete;
      const cw = Math.round(m.b * d), ch = Math.round(m.h * d);
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    };
    const stand = () => {
      // Handy: nichts klebt, die Seite läuft beim Wischen einfach durch. Kommt die Überschrift ins Bild, blendet der Behälter in einem Zug ein und bleibt da (Stefan, 31.12.2026: „durchscrollen, flüssig, schnell“).
      if (klein) { if (!offen) offen = ruhig.matches || U.getBoundingClientRect().top < window.innerHeight * 0.94; return offen ? 1 : 0; }
      const strecke = W.offsetHeight - B.offsetHeight;
      const p = strecke > 0 ? klemm(-W.getBoundingClientRect().top / strecke) : 0;
      // Rechner: kurze Strecke, jeder Wisch bewegt sofort etwas. Kurz vor dem Ende steht das Fenster offen und läuft gleich mit der Seite weiter, kein Stillstand mehr.
      return ruhig.matches ? (p < 0.3 ? 0 : 1) : klemm(p / 0.96);
    };

    /** Alle Tropfen für diesen Augenblick. v: wie weit gescrollt ist (nur Rechner), hx/hy: dort treffen sie sich, auf/hoch: wie weit der erste schon Behälter ist. */
    const malen = (v: number, hx = 0, hy = 0, auf = 0, hoch = 0) => {
      const still = ruhig.matches, klar = !da ? 0 : still ? 1 : weich(0, 0.55, zeit - seit), R = m.r, stand: Tropfen[] = []; let kern = R;
      TROPFEN.forEach((a, i) => {
        const o = tr[i], p = klein ? a.h : a.r, ph = i * 2.4 + 0.6, z = klemm(o.z);
        const [rest, sx, sy] = still || a.nach ? [0, 1, 1] : fallen((zeit - los - WARTET[i]) / DAUER);
        let x: number, y: number, r = p[2] * R * (1 + 0.014 * Math.sin(zeit * 0.9 + ph));
        if (a.nach) { // die Perle löst sich aus dem einen, treibt im Bogen hinüber und geht im anderen auf
          const [von, zu, dauer] = a.nach, s = 0.5 - 0.5 * Math.cos(Math.PI * 2 * ((zeit / dauer + 0.12) % 1)), k = s * s * (3 - 2 * s), A = tr[von], B = tr[zu], q = Math.sin(Math.PI * k) * R * 0.14;
          x = mix(A.x, B.x, k) + q; y = mix(A.y, B.y, k) - q * 0.4; r *= still ? 0 : weich(1.9, 3, zeit - los);
          const sp = klemm((zeit - los - 0.5 - 0.09 * (i - 7)) / 0.62); // beim Aufkommen spritzt sie einmal hoch und fällt in den nächsten
          if (!still && sp > 0 && sp < 1) { x = mix(A.x, B.x, sp); y = mix(A.y, B.y, sp) - Math.sin(Math.PI * sp) * R * 0.62; r = p[2] * R * (1 - 0.25 * sp); }
        } else {
          // langsames Treiben, weit genug, dass sich Nachbarn immer wieder berühren
          x = m.kx + (p[0] + 0.062 * Math.cos(zeit * 0.31 + ph) + 0.03 * Math.sin(zeit * 0.53 + ph * 2)) * R;
          y = m.ky + (p[1] + 0.07 * Math.sin(zeit * 0.37 + ph * 1.3) + 0.022 * Math.cos(zeit * 0.71 + ph)) * R;
        }
        x += o.ax; y += o.ay;
        if (z > 0 && !a.nach) { // zusammenlaufen: im leichten Bogen zur Mitte, der erste wächst, die übrigen gehen in ihm auf
          const bogen = Math.sin(Math.PI * z) * R * (i % 2 ? -0.16 : 0.16);
          const zu = i ? weich(0.12, 1, z) : z; // erst klein werden, dann hinüberziehen: so bleibt der Umriss immer ein Tropfen und wird nie zur Wolke
          x = mix(x, herz.x, zu) + bogen; y = mix(y, herz.y + (i ? R * 0.1 : 0), zu) - bogen * 0.6; r = mix(r, i ? R * 0.09 : R * (klein ? 0.72 : 0.7), i ? weich(0, 0.5, z) : z);
        }
        if (i && v > 0) { const g = sanft(0.006 * i, 0.4 + 0.012 * i, v), bogen = Math.sin(Math.PI * g) * R * (i % 2 ? -0.07 : 0.07); x = mix(x, hx, g) + bogen; y = mix(y, hy, g) - bogen * 0.4; r = mix(r, R * 0.2, g); }
        if (!i && v > 0) { const g = sanft(0, 0.36, v); x = mix(x, hx, g); y = mix(y, hy, g); r = kern = mix(r, R * 0.62, g); mitte0.x = x; mitte0.y = y; mitte0.r = kern; }
        o.x = x; o.y = y - rest * (y + r * 1.3); o.r = r;
        const rund = i ? 1 - z * 0.7 : (1 - sanft(0.02, 0.3, v)) * (1 - z * 0.6), f = a.form, ort = blickort(a, i);
        stand.push({ x: o.x, y: o.y, r, phase: ph, form: [mix(1, f[0], rund), mix(1, f[1], rund), f[2] * rund + 0.07 * Math.sin(zeit * 0.4 + ph) * rund, f[3] * (i ? 1 : 1 - sanft(0.02, 0.3, v)) * (i ? 1 : 1 - 0.12 * z)], unruhe: (a.unruhe + 0.012 * Math.sin(Math.PI * z) + Math.min(0.05, Math.abs(o.q) * 0.2)) * (i ? 1 : 1 - sanft(0, 0.28, v)),
          sx: sx * (1 + o.q), sy: sy * (1 - o.q), anteil: a.bilder ? klar : 0, wx: ort[0], wy: ort[1], felder: 0.52 + 0.28 * p[2] - (i ? 0 : 0.13 * z), handschuh: a.bilder?.includes(ROSA) });
      });
      glas!.malen(stand, m.b, m.h, 8 + zeit, R * (klein ? 0.078 : 0.07), [mix(kern, m.tb / 2, auf), mix(kern, m.th / 2, hoch), mix(Math.min(kern, mix(kern, m.th / 2, hoch)), m.ecke, sanft(0, 1, auf)), sanft(0, 0.24, auf)], sanft(0.1, 0.46, v));
    };
    /** Bilder ziehen weiter, der Maus entgegen, zusammenlaufen, nachschwingen. */
    const leben = (dt: number) => {
      const da0 = zeit - los > 2.6 && fort < 0.02, nahe = Math.hypot(maus.x - m.kx, maus.y - m.ky) < m.r * 1.08;
      drin = nahe && da0 ? drin + dt : 0;
      if (klein && da0 && zeit > selbst + 11) selbst = zeit + 4.6; // ohne Maus: ab und zu von selbst
      const eins = drin > 0.45 || zeit < selbst, f = 1 - Math.exp(-dt * 3.2);
      const zx = nahe ? m.kx + (maus.x - m.kx) * 0.42 : m.kx, zy = nahe ? m.ky + (maus.y - m.ky) * 0.42 : m.ky;
      if (!herz.an) { herz.x = zx; herz.y = zy; herz.an = true; } herz.x += (zx - herz.x) * f; herz.y += (zy - herz.y) * f;
      TROPFEN.forEach((a, i) => {
        const o = tr[i], n = a.bilder?.length ?? 0, w = eins ? 3.4 - i * 0.22 : 2.5 + (i % 4) * 0.2; // jeder kommt und geht in seinem eigenen Takt
        o.vz += ((eins ? 1 : 0) - o.z) * w * w * dt - o.vz * 2 * w * dt; o.z += o.vz * dt;
        if (n > 1 && zeit - los > o.wann && o.w === 0) o.w = 1e-4;
        if (o.w > 0) { o.w += dt / 2.6; if (o.w >= 1) { o.w = 0; o.nr = (o.nr + 1) % n; o.wann = zeit - los + a.alle!; } }
        const dx = maus.x - o.x, dy = maus.y - o.y, l = Math.hypot(dx, dy) || 1, nah = klemm(1.7 - l / Math.max(1, o.r)) * (1 - klemm(o.z)); // unter der Maus zieht es ihn ein Stück hin
        o.vx += (dx * 0.2 * nah - o.ax) * 24 * dt; o.vy += (dy * 0.2 * nah - o.ay) * 24 * dt; const b = Math.exp(-dt * 5); o.vx *= b; o.vy *= b; o.ax += o.vx * dt; o.ay += o.vy * dt;
        const ziel = klemm(Math.abs(o.vx) / 500) * 0.12 - klemm(Math.abs(o.vy) / 500) * 0.12; o.vq += ((ziel - o.q) * 90 - o.vq * 5) * dt; o.q += o.vq * dt;
      });
    };
    /** Der Grund wird beim Scrollen von Weiß zu ganz hellem Grau (derselbe Ton wie im Abschnitt darunter), der Himmel verblasst. */
    const grund = (roh: number) => {
      const g = Math.round(roh * 60) / 60; if (g === ton) return; ton = g; // nur malen lassen, wenn sich wirklich etwas ändert
      const c = (a: number, b: number) => Math.round(mix(a, b, g) * 10) / 10;
      W.style.backgroundColor = g > 0 ? `rgb(${c(253, 245)} ${c(253, 245)} ${c(253, 247)})` : ""; W.style.setProperty("--himmel", (1 - g).toFixed(3));
    };

    /** Handy: Die Tropfen bleiben oben. Unter dem Satz blenden Überschrift und Behälter weich ein wie Glas, das klar wird: kein Aufziehen, fast unbemerkt (Stefan, 31.12.2026). */
    const zeichnenHandy = (v: number) => {
      const to = weich(0, 0.5, v), x = weich(0.08, 0.8, v);
      K.style.opacity = cv.style.opacity = T.style.opacity = ""; grund(weich(0.12, 0.7, window.scrollY / Math.max(1, m.h + 260)));
      U.style.opacity = String(to); U.style.transform = `translate3d(0,${(1 - to) * 14}px,0)`;
      F.style.opacity = String(x); F.style.filter = ""; F.style.transform = x < 1 ? `translate3d(0,${(1 - x) * 16}px,0) scale(${mix(0.985, 1, x)})` : "";
      const soll = v > 0.85 && sichtbar;
      if (soll !== spielt) { spielt = soll; A.inert = true; H.toggleAttribute("data-an", soll); }
      if (!glas || cv.getBoundingClientRect().bottom < 0) return;
      malen(0);
    };

    const zeichnen = (v: number) => {
      if (klein) { zeichnenHandy(v); return; }
      F.style.filter = "";
      // Eine einzige ruhige Bewegung, wie wenn am iPhone eine App aufgeht: Die Tropfen fließen zusammen, der große wächst zum Behälter und das Fenster wächst darin mit. Nichts zieht der Reihe nach ein, alles läuft auf derselben Kurve.
      const auf = sanft(0.12, 0.9, v), hoch = sanft(0.16, 0.95, v), a = TROPFEN[0].r, g = sanft(0, 0.8, v);
      const x = mix(m.kx + a[0] * m.r * 0.4, m.tx, g), y = mix(m.ky, m.ty, g);
      K.style.opacity = String(1 - sanft(0.01, 0.22, v)); // der Text ist weg, bevor die Tropfen hinter ihn wandern
      grund(sanft(0, 0.6, v));
      // Steht das Fenster groß da, lässt es sich anklicken und die Vorführung läuft; vorher ist es für Maus und Tastatur nicht da.
      const soll = v > 0.9 && sichtbar;
      if (soll !== spielt) {
        spielt = soll; const tisch = soll && F.dataset.ansicht !== "handy"; F.toggleAttribute("data-an", soll); A.inert = !tisch; if (wahl.current) wahl.current.inert = !soll; A.dispatchEvent(new CustomEvent("neu-an", { detail: tisch })); if (!soll) A.dispatchEvent(new CustomEvent("neu-wahl", { detail: 0 }));
      }
      const to = sanft(0.5, 0.96, v); U.style.opacity = String(to); U.style.transform = `translate3d(0,${(1 - to) * 22}px,0)`;
      const fertig = ruhig.matches || !glas ? v >= 1 || !glas : v >= 1;
      if (!fertig && glas) { if (v > 0.03) los = Math.min(los, zeit - 9); malen(v, x, y, auf, hoch); } // wer schon scrollt, wartet nicht auf den Fall
      // Behälter und Fenster liegen genau in der gemalten Form: gleiche Mitte, gleiche Größe, gleiche Ecken.
      const klar = ruhig.matches ? Number(v >= 1) : sanft(0.2, 0.44, v), hell = ruhig.matches ? klar : sanft(0.27, 0.56, v);
      T.style.opacity = String(klar); F.style.opacity = String(hell); cv.style.opacity = fertig ? "0" : "";
      if (fertig || !glas || ruhig.matches) { T.style.clipPath = F.style.clipPath = F.style.transform = ""; return; }
      const r = mitte0.r, hb = mix(r, m.tb / 2, auf), hh = mix(r, m.th / 2, hoch), e = mix(Math.min(r, hh), m.ecke, sanft(0, 1, auf)), s = mix(0.72, 1, auf), cx = m.fx + m.fw / 2, cy = m.fy + m.fh / 2, dx = mitte0.x - m.tx, dy = mitte0.y - m.ty;
      const form = (l: number, o: number, b: number, h: number, k: number) => `inset(${((mitte0.y - hh - o) / k).toFixed(2)}px ${((l + b - mitte0.x - hb) / k).toFixed(2)}px ${((o + h - mitte0.y - hh) / k).toFixed(2)}px ${((mitte0.x - hb - l) / k).toFixed(2)}px round ${(e / k).toFixed(2)}px)`;
      T.style.clipPath = form(m.tx - m.tb / 2, m.ty - m.th / 2, m.tb, m.th, 1);
      // Das Fenster wächst um seine Mitte und wandert mit der Form; der Ausschnitt wird deshalb in sein eigenes Maß umgerechnet.
      const l = cx + dx - (m.fw / 2) * s, o = cy + dy - (m.fh / 2) * s;
      F.style.transform = `translate3d(${dx.toFixed(2)}px,${dy.toFixed(2)}px,0) scale(${s.toFixed(4)})`;
      F.style.clipPath = hell > 0 ? form(l, o, m.fw * s, m.fh * s, s) : "";
    };

    const lauf = (jetzt: number) => {
      const dt = Math.min((jetzt - vorher) / 1000, 0.05);
      vorher = jetzt; zeit += dt;
      // Dem Scrollen mit Trägheit nach: weich los, weich ins Ziel, ohne Überschwingen (gedämpfte Feder in festen kleinen Schritten).
      const p = stand();
      for (let z = dt; z > 0; z -= 1 / 240) { const h = Math.min(z, 1 / 240), w = klein ? 8 : 8.5; eile = Math.max(-TEMPO, Math.min(TEMPO, eile + ((p - fort) * w * w - 2 * w * eile) * h)); fort += eile * h; }
      if (Math.abs(p - fort) < 0.0004 && Math.abs(eile) < 0.002) { fort = p; eile = 0; }
      fort = klemm(fort);
      // Erst wenn es wirklich zäh ist (unter rund 21 Bilder je Sekunde), etwas gröber malen. 30 je Sekunde sind kein Zeichen dafür: so taktet das iPhone im Stromsparmodus immer (Stefan, 31.12.2026: „voll unscharf“).
      if (da && jetzt - letzte < 400) { langsam += ((jetzt - letzte > 47 ? 1 : 0) - langsam) * 0.03; if (langsam > 0.8 && guete > 0.55) { guete *= 0.8; langsam = 0; messen(); } }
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
    // Erst die kleine Fassung, damit die Tropfen sofort fallen, danach in Ruhe die große (nicht im Datensparmodus).
    const laden = (gross = false) => {
      if (!glas) return;
      const img = new Image(); img.src = gross ? BILDER : KLEIN;
      img.decode().then(() => {
        if (aus || !glas) return;
        glas.bilder(img); if (!da) seit = zeit; da = true; W.dataset.da = gross ? "2" : "1"; zeichnen(Math.max(fort, 0));
        if (!gross && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) setTimeout(() => laden(true), 1200);
      }, () => {});
    };

    messen(); schalten(); laden();
    const umschalten = () => { spielt = null; zeichnen(Math.max(fort, 0)); };
    F.addEventListener("neu-ansicht", umschalten);

    const groesse = new ResizeObserver(neu);
    groesse.observe(B); groesse.observe(W); groesse.observe(S);
    const blick = new IntersectionObserver(([e]) => { sichtbar = e.isIntersecting; schalten(); });
    blick.observe(W);
    const wo = (e: PointerEvent) => { const q = cv.getBoundingClientRect(); return [e.clientX - q.left, e.clientY - q.top]; };
    const zeigen = (e: PointerEvent) => { if (e.pointerType === "touch") return; const o = wo(e); maus.x = o[0]; maus.y = o[1]; }; // nicht als [maus.x, maus.y] = …: daraus macht der Verkleinerer beim Bauen ungültigen Code, die ganze Seite startet dann nicht
    // Antippen: der Tropfen federt und zieht zum nächsten Bild weiter, am Handy laufen dazu alle zusammen.
    const tippen = (e: PointerEvent) => {
      if ((e.target as Element).closest?.("a, button, input")) return;
      const [x, y] = wo(e), i = tr.findIndex((o, n) => !TROPFEN[n].nach && Math.hypot(x - o.x, y - o.y) < o.r);
      if (i >= 0 && da && fort < 0.03) { tr[i].vq += 1.5; tr[i].wann = 0; if (klein) selbst = zeit + 4.6; }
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
      groesse.disconnect(); blick.disconnect(); F.removeEventListener("neu-ansicht", umschalten);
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

  useEffect(() => { tafel.current!.dispatchEvent(new Event("neu-ansicht")); }, [ansicht]);

  return (
    <div ref={weg} className={s.weg}>
      {/* Derselbe hellblaue Himmel wie im Kopf der Unterseiten (Stefan, 30.12.2026); Regeln in styles/web-neu.css und hellblau.css. Liegt hinter Kugel und Text. */}
      <span className="hero-rauch" aria-hidden><i /><i /></span>
      <div ref={klebe} className={s.klebe}>
      <div ref={buehne} className={s.buehne}>
        <canvas ref={flaeche} className={s.flaeche} aria-hidden />
        <div ref={traeger} className={s.traeger} aria-hidden />
        <h2 ref={titelRef} className={s.fenstertitel}>{titel[0]}<br /><span>{titel[1]}</span></h2>
        <div ref={tafel} className={s.tafel} data-ansicht={ansicht}>
          {/* Rechner oder Handy: kleiner Umschalter oben rechts im Behälter (Stefan, 31.12.2026). Am Handy selbst steht immer das Telefon. */}
          <div ref={wahl} className={s.schalter} role="group" aria-label={aria} inert>
            {(["tisch", "handy"] as const).map((k, i) => <button key={k} type="button" aria-pressed={ansicht === k} aria-label={geraete[i]} title={geraete[i]} onClick={() => setAnsicht(k)}><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={k === "tisch" ? "M4 4h12a1.3 1.3 0 0 1 1.300 1.300v7a1.300 1.300 0 0 1-1.300 1.300H4a1.300 1.300 0 0 1-1.300-1.300v-7A1.300 1.300 0 0 1 4 4zM7.500 16.500h5M10 13.600v2.900" : "M7 2.800h6a1.500 1.500 0 0 1 1.500 1.500v11.400a1.500 1.500 0 0 1-1.500 1.500H7a1.500 1.500 0 0 1-1.500-1.500V4.300A1.500 1.500 0 0 1 7 2.800zM9 14.800h2"} /></svg></button>)}
          </div>
          <div ref={fenster} className={s.fenster} data-neu-fenster role="group" aria-label={aria} inert><NeuApp t={app} locale={locale} /></div>
          <div ref={handy} className={s.handy} data-neu-telefon role="img" aria-label={aria}>{SCHIRME.map((n) => /* eslint-disable-next-line @next/next/no-img-element */ <img key={n} src={`/media/neu/app/handy-${n}.webp?v=6`} alt="" width={780} height={1696} loading="lazy" draggable={false} />)}</div>
        </div>
      </div>
      <div ref={kopf} className={s.oben}>{children}</div>
      </div>
    </div>
  );
}
