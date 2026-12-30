"use client";

import { useEffect, useRef, type ReactNode } from "react";
import NeuApp, { type AppTexte } from "./NeuApp";
import { Seide } from "@/lib/seide";
import s from "./neu.module.css";

/**
 * Nello trägt die App (Stefan, 30.12.2026): Im Kopf steht er groß und ruhig, die App-Ansichten liegen auf der Seide.
 * Beim Scrollen breitet er sich zum Behälter aus und bleibt immer hinter dem App-Fenster, das vor ihm groß wird. Nie steht das Fenster frei.
 * [data-wahl] neben Nello: Mit der Maus darüber (oder angetippt) wechselt der Bildschirm auf der Seide und im Fenster.
 * Im Fenster, am Handy im Telefonrahmen, steht die App selbst (NeuApp.tsx), kein Video und kein Bild: scharf in jeder Größe und zum Anklicken.
 * Am Handy überlappt nichts (Stefan, 30.12.2026): Nello steht oben und scrollt mit hinaus, der Satz mit den Tasten bleibt unter der Kopfzeile stehen, erst darunter erscheint die Überschrift und dann öffnet sich der Behälter aus einem Tropfen. Danach scrollt alles normal weiter.
 * Drei fast gleich große Tropfen (Stefan, 31.12.2026): links ein Mensch, in der Mitte die App, unten das Team. Sie fallen nacheinander; am Rechner fließen beim Scrollen die zwei äußeren in den mittleren, der sich dann zum App-Fenster öffnet.
 * [data-kugel] gibt den Platz im Kopf vor, [data-tropfen] darin Ort und Größe der drei Tropfen (ohne WebGL stehen sie als Bilder da), .traeger die Fläche des Behälters.
 */
const WAND = "/media/neu/wand-fotos.webp?v=5"; // echte Menschen mit der App: scripts/neu/wand-fotos.html, kachelt nahtlos (vorher wand.webp mit den App-Ansichten)
/** Die Ansichten in der Reihenfolge der Auswahl; 0 ist die Bilderwand, das Fenster zeigt dann die Schicht. */
const BILD = ["heute", "heute", "plan", "team", "objekte"].map((n) => `/media/neu/app/${n}.webp?v=2`); // aus NeuApp, scripts/neu/app-bilder.cjs
const HANDY = ["heute", "heute", "plan", "team", "objekte"].map((n) => `/media/neu/app/handy-${n}.webp?v=2`); // dieselbe App im Telefon, scripts/neu/app-bilder.cjs

/** Was in den drei Tropfen steht: Ort auf der Bilderwand. Der zweite trägt die App und wird zum Fenster. */
const MOTIV = [[0.107, 0.15], [0.142, 0.372], [0.132, 0.635]] as const, HAUPT = 1;
/** So viel der Bilderwand (1440 breit) zeigt ein Tropfen von der Mitte bis zum Rand. */
const BLICK = 176;
/** Der Fall eines Tropfens: Zeit, Rest des Wegs von oben, Breite, Länge. Er hängt am Rand, wird lang, reißt ab, fällt immer schneller und schwingt nach. */
const FALL = [[0, 1, 0.34, 0.3], [0.3, 0.93, 0.5, 0.56], [0.42, 0.84, 0.46, 0.82], [0.66, 0, 0.9, 1.12], [0.75, -0.02, 1.08, 0.92], [0.84, 0.01, 0.975, 1.03], [0.93, 0, 1.01, 0.992], [1, 0, 1, 1]];
const fallen = (p: number) => {
  if (p >= 1) return [0, 1, 1];
  const i = Math.max(1, FALL.findIndex((f) => f[0] > p)), a = FALL[i - 1], b = FALL[i];
  let x = Math.max(0, p - a[0]) / (b[0] - a[0]); x = i === 3 ? x * x : x * x * (3 - 2 * x);
  return [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * x);
};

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
    const knoepfe = [...W.querySelectorAll<HTMLButtonElement>("[data-wahl]")], kugel = W.querySelector<HTMLElement>("[data-kugel]")!;
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)");
    let seide = Seide.auf(cv);
    let aus = false, da = false, sichtbar = true, spielt: boolean | null = null, bild = 0, vorher = 0, zeit = 0, fort = -1;
    // Auswahl: `wahl` ist gewünscht, auf der Seide läuft gerade der Wechsel von -> zu.
    let wahl = 0, von = 0, zu = 0, w = 0, einzel = 0, klein = false;
    const ziel = [0, 0], z = [0, 0];
    // Maus auf Nello, in Radien ab seiner Mitte, y nach unten. `nah` 0 bis 1: wie stark die Seide nachgibt.
    const maus = { x: 9, y: 9, vx: 0, vy: 0, zx: 9, zy: 9 }, ort = { x: 0, y: 0, r: 1 };
    const tr = [0, 1, 2].map(() => ({ x: 0, y: 0, r: 100, jx: 0, jy: 0, jr: 1, nah: 0, dx: 0, dy: 0 })); // Platz im Kopf, jetziger Ort, Nähe der Maus, Drehung
    const teile = [...W.querySelectorAll<HTMLElement>("[data-tropfen]")];
    let los = 1e9; // Zeit, zu der die Tropfen zu fallen beginnen
    const m = { b: 1, h: 1, kx: 0, ky: 0, r: 200, tx: 0, ty: 0, tb: 1, th: 1, fb: 1, ecke: 28 };

    /** Orte einmal messen, nicht bei jedem Bild. */
    const messen = () => {
      klein = H.offsetWidth > 0;
      m.b = klein ? cv.clientWidth : B.clientWidth; m.h = klein ? cv.clientHeight : B.clientHeight;
      const w0 = (klein ? S : W).getBoundingClientRect(), k = kugel.getBoundingClientRect();
      m.r = k.width / 2; m.kx = k.left - w0.left + m.r; m.ky = k.top - w0.top + m.r;
      teile.forEach((e, i) => { const q = e.getBoundingClientRect(); tr[i].r = q.width / 2; tr[i].x = q.left - w0.left + q.width / 2; tr[i].y = q.top - w0.top + q.height / 2; });
      m.tb = T.offsetWidth; m.th = T.offsetHeight; m.tx = T.offsetLeft + m.tb / 2; m.ty = T.offsetTop + m.th / 2;
      m.fb = klein ? H.offsetWidth : A.offsetWidth; spielt = null;
      m.ecke = parseFloat(getComputedStyle(T).borderTopLeftRadius) || 0;
      // Höchstens rund 4 Mio. Bildpunkte, damit es auf großen Schirmen flüssig bleibt.
      const d = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4e6 / (m.b * m.h)));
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

    /** Einen der drei Tropfen malen. g: wie weit er schon im mittleren aufgegangen ist (0 bis 1), hx/hy/hr: Ort und Größe des mittleren. */
    const tropfen = (i: number, g: number, erster: boolean, hx = 0, hy = 0, hr = 0) => {
      const o = tr[i], still = 1 - g, [rest, sx, sy] = ruhig.matches ? [0, 1, 1] : fallen((zeit - los - i * 0.26) / 2.7);
      const bogen = Math.sin(Math.PI * g) * o.r * (i ? 0.5 : -0.5);
      o.jr = mix(o.r * (1 + 0.012 * Math.sin(zeit * 0.9 + i * 2)), hr * 0.42, g);
      o.jx = mix(o.x + Math.cos(zeit * 0.42 + i * 1.9) * o.r * 0.035 * still, hx, g) + bogen;
      o.jy = mix(o.y + Math.sin(zeit * 0.6 + i * 2.2) * o.r * 0.06 * still, hy, g) - rest * (o.y + o.r * 0.12);
      seide!.malen({
        x: o.jx, y: o.jy, t: 8 + zeit + i * 5.3, radius: o.jr, ruhe: mix(0.97, 0.82, o.nah), tropfen: 1, streck: [sx, sy], deck: 1 - weich(0.72, 1, g),
        maus: [maus.x * ort.r / o.jr + (ort.x - o.jx) / o.jr, -(maus.y * ort.r / o.jr + (ort.y - o.jy) / o.jr), o.nah * 0.5 * still], kraft: 1.15, bilder: 1, weite: BLICK / o.jr,
        bildX: MOTIV[i][0] + 0.014 * Math.sin(zeit * 0.2 + i * 2) + o.dx, bildY: MOTIV[i][1] + 0.01 * Math.sin(zeit * 0.16 + i) + o.dy,
      }, m.b, m.h, undefined, !erster);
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
      if (!da || !seide || cv.getBoundingClientRect().bottom < 0) return;
      for (const i of [0, 2, HAUPT]) tropfen(i, 0, i === 0);
    };

    const zeichnen = (v: number) => {
      if (klein) { zeichnenHandy(v); return; }
      F.style.clipPath = "";
      const auf = weich(0.1, 0.72, v), gross = weich(0.2, 0.84, v);
      const H0 = tr[HAUPT], frei = 1 - weich(0, 0.2, v);
      const x = mix(H0.x + Math.cos(zeit * 0.42 + 1.9) * H0.r * 0.035 * frei, m.tx, weich(0, 0.6, v)), y = mix(H0.y + Math.sin(zeit * 0.6 + 2.2) * H0.r * 0.06 * frei, m.ty, weich(0, 0.6, v)) + m.h * 0.04 * Math.sin(Math.PI * auf);
      K.style.opacity = String(1 - weich(0.02, 0.24, v)); // der Text ist weg, bevor Nello hinter ihn wandert
      // Das Fenster kommt aus Nellos Mitte nach vorn und richtet sich auf.
      // Ist ein Bildschirm gewählt, wächst das Fenster genau aus ihm heraus.
      const start = mix(0.16, (1.68 * m.r) / m.fb, einzel);
      F.style.opacity = String(klemm((v - mix(0.2, 0.05, einzel)) / 0.1));
      F.style.transform = `translate3d(${(x - m.tx) * (1 - gross)}px,${(y - m.ty) * (1 - gross)}px,0) perspective(1400px) rotateX(${(1 - gross) * 26 * (1 - einzel * (1 - auf))}deg) scale(${mix(start, 1, gross)})`;
      // Steht das Fenster groß da, lässt es sich anklicken und die Vorführung läuft; vorher ist es für Maus und Tastatur nicht da.
      const soll = v > 0.72 && sichtbar;
      if (soll !== spielt) {
        spielt = soll;
        for (const Z of [A, H]) { const an = soll && Z.offsetWidth > 0; Z.inert = !an; Z.dispatchEvent(new CustomEvent("neu-an", { detail: an })); if (!an) Z.dispatchEvent(new CustomEvent("neu-wahl", { detail: wahl })); }
      }
      T.style.opacity = String(weich(0.5, 0.9, v)); // Behälter im gemalten Wellenbild, das Fenster sitzt kleiner darin (Stefan, 31.12.2026, 9 Uhr)
      // Kein Behälter mehr hinter dem Fenster (Stefan, 31.12.2026): Nello löst sich auf, während das Fenster aus ihm kommt, darüber blendet die Überschrift ein.
      cv.style.opacity = v > 0.01 ? String(1 - weich(0.4, 0.66, v)) : "";
      const to = weich(0.6, 0.9, v); U.style.opacity = String(to); U.style.transform = `translate3d(0,${(1 - to) * 26}px,0)`;
      if (!da || !seide) return;
      if (v > 0.03) los = Math.min(los, -9); // wer schon scrollt, wartet nicht auf den Fall
      // Der mittlere Tropfen wird größer, während die beiden anderen in ihn hineinlaufen.
      const r = mix(H0.r * (1 + 0.012 * Math.sin(zeit * 0.9 + 2)), m.r * 1.15, weich(0.03, 0.42, v)), ruhe = 1 - weich(0.02, 0.2, v), nah = H0.nah;
      const [rest, sx, sy] = ruhig.matches ? [0, 1, 1] : fallen((zeit - los - HAUPT * 0.26) / 2.7);
      ort.x = x; ort.y = y; ort.r = r; H0.jx = x; H0.jy = y; H0.jr = r;
      tropfen(0, weich(0, 0.3, v), true, x, y, r); tropfen(2, weich(0.03, 0.34, v), false, x, y, r);
      seide.malen({
        x, y: y - rest * (H0.y + H0.r * 0.12), streck: [sx, sy], t: 13.3 + zeit, radius: r, ruhe: mix(mix(0.97, 0.82, nah), 1, Math.max(auf, einzel * 0.55)) /* fast rund wie die echte Kugel, unter der Maus gibt sie nach */, auf, tropfen: (1 - weich(0.05, 0.4, v)) * (1 - einzel * 0.6) /* im Kopf leicht ein Wassertropfen, beim Öffnen und bei einem einzelnen Bildschirm rund */, maus: [maus.x, -maus.y, nah * ruhe * 0.55], kraft: mix(1.15, 1, auf),
        halbB: m.tb / 2, halbH: m.th / 2, ecke: m.ecke, bilder: 1 - weich(0.22, 0.52, v), weite: mix(BLICK, 420, weich(0.03, 0.5, v)) / r,
        von, zu, wechsel: w * w * (3 - 2 * w), format: [0.84, 0.525, 0.03, 0],
        bildX: MOTIV[HAUPT][0] + 0.014 * Math.sin(zeit * 0.2 + 2) + z[0] * 0.01 + H0.dx, bildY: MOTIV[HAUPT][1] + 0.01 * Math.sin(zeit * 0.16 + 1) - z[1] * 0.014 + H0.dy,
      }, m.b, m.h, undefined, true);
    };

    /** Einen Schritt weiter; wartet schon die nächste Ansicht, läuft die Falte schneller durch. */
    const wechseln = (dt: number) => {
      if (zu === von && wahl !== von && seide?.hat(wahl)) { zu = wahl; w = 0; }
      if (zu !== von) { w += dt * (wahl === zu ? 0.95 : 2.8); if (w >= 1) { von = zu; w = 0; } }
      einzel += (Number(wahl > 0) - einzel) * (1 - Math.exp(-dt * 5));
    };
    const holen = (nr: number) => {
      const img = new Image();
      img.onload = () => { if (aus || !seide || seide.hat(nr)) return; seide.bild(nr, img); if (ruhig.matches) sofort(); };
      img.src = (klein ? HANDY : BILD)[nr];
    };
    const sofort = () => { if (seide?.hat(wahl)) { von = zu = wahl; w = 0; } einzel = Number(wahl > 0); zeichnen(Math.max(fort, 0)); };
    const waehlen = (nr: number) => {
      if (nr === wahl) return;
      wahl = nr;
      knoepfe.forEach((b, i) => b.setAttribute("aria-pressed", String(i === nr)));
      for (const Z of [A, H]) Z.dispatchEvent(new CustomEvent("neu-wahl", { detail: nr }));
      if (!da) kugel.style.background = nr ? `url(${BILD[nr]}) center / cover` : "";
      if (seide && nr && !seide.hat(nr)) holen(nr);
      if (ruhig.matches) sofort();
    };

    const lauf = (jetzt: number) => {
      const dt = Math.min((jetzt - vorher) / 1000, 0.05);
      vorher = jetzt; zeit += dt;
      const f = 1 - Math.exp(-dt * 10), p = stand();
      fort = Math.abs(p - fort) < 0.0004 ? p : fort + (p - fort) * f;
      z[0] += (ziel[0] - z[0]) * f * 0.2; z[1] += (ziel[1] - z[1]) * f * 0.2;
      // Maus weich nachführen.
      const g = 1 - Math.exp(-dt * 14), ax = maus.x, ay = maus.y;
      if (Math.hypot(maus.zx - ax, maus.zy - ay) > 1.2) { maus.x = maus.zx; maus.y = maus.zy; maus.vx = maus.vy = 0; }
      else { maus.x += (maus.zx - ax) * g; maus.y += (maus.zy - ay) * g; if (dt > 0) { maus.vx = (maus.x - ax) / dt; maus.vy = (maus.y - ay) / dt; } }
      // Unter der Maus gibt der Tropfen nach und dreht sich in ihre Richtung (Stefan, 30.12.2026); wer verlassen wird, dreht langsam zurück zu seinem Bild.
      const px = ort.x + maus.x * ort.r, py = ort.y + maus.y * ort.r;
      for (const o of tr) {
        const ex = (px - o.jx) / o.jr, ey = (py - o.jy) / o.jr, k = 1 - Math.exp(-dt * 0.5);
        o.nah += (Number(Math.hypot(ex, ey) < 1.1) - o.nah) * (1 - Math.exp(-dt * 4));
        o.dx += klemm((ex + 1) / 2) * 2 * o.nah * dt * 0.06 - o.nah * dt * 0.06 - o.dx * k * (1 - o.nah); o.dy += (klemm((ey + 1) / 2) * 2 - 1) * o.nah * dt * 0.05 - o.dy * k * (1 - o.nah);
      }
      wechseln(dt); zeichnen(fort);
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
      img.onload = () => { if (aus || !seide) return; seide.bild(0, img); da = true; if (los > 1e8) los = zeit + 0.15; W.dataset.da = "1"; for (let nr = 1; nr < BILD.length; nr++) holen(nr); zeichnen(Math.max(fort, 0)); };
      img.src = WAND;
    };

    messen(); schalten(); laden();

    const groesse = new ResizeObserver(neu);
    groesse.observe(B); groesse.observe(W); groesse.observe(S);
    const blick = new IntersectionObserver(([e]) => { sichtbar = e.isIntersecting; schalten(); });
    blick.observe(W);
    const zeigen = (e: PointerEvent) => {
      maus.zx = (e.clientX - ort.x) / ort.r; maus.zy = (e.clientY - ort.y) / ort.r;
      if (e.pointerType === "touch") return;
      ziel[0] = Math.max(-1, Math.min(1, (2 * (e.clientX - m.kx)) / window.innerWidth));
      ziel[1] = Math.max(-1, Math.min(1, (2 * (m.ky - e.clientY)) / window.innerHeight));
    };
    const rollen = () => { if (ruhig.matches) { fort = stand(); zeichnen(fort); } };
    const verloren = (e: Event) => { e.preventDefault(); da = false; delete W.dataset.da; };
    const zurueck = () => { seide = Seide.auf(cv); laden(); };
    // Maus: darüberfahren genügt. Finger und Tastatur: antippen.
    const aufKnopf = (e: Event) => {
      const nr = knoepfe.indexOf((e.target as Element).closest<HTMLButtonElement>("[data-wahl]")!);
      if (nr >= 0 && (e.type === "click" || (e as PointerEvent).pointerType === "mouse")) waehlen(nr);
    };
    K.addEventListener("pointerover", aufKnopf);
    K.addEventListener("click", aufKnopf);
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
      K.removeEventListener("pointerover", aufKnopf);
      K.removeEventListener("click", aufKnopf);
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
