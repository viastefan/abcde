"use client";

import { useEffect, useRef } from "react";
import { nello3d, type Haltung, type Wer } from "@/lib/nello3d";
import { nahe } from "@/lib/nahe";
import s from "./nello.module.css";

const HALB: [number, number] = [0.66, 0.66];
/** Feder: zieht einen Wert weich zu seinem Ziel und schwingt etwas nach, wie Plüsch. */
class Feder { x = 0; v = 0; constructor(private k: number, private d: number) {} zu(ziel: number, dt: number) { this.v += ((ziel - this.x) * this.k - this.v * this.d) * dt; return (this.x += this.v * dt); } }

/** Was am Kostüm für sich lebt: Der Anzug zeigt, der Hut läuft mit Armen und Fuß, die Schürze schüttelt die Sprühflasche, der Wagen wackelt mit dem Mopp. */
function gelenke(wer: Wer | null, t: number, schwung: number, rede: number): [number, number, number] {
  if (wer === "anzug" || wer === "sicher") return [0.07 * Math.sin(t * 1.5) + rede * 0.14 - schwung * 0.05, 0, 0];
  if (wer === "hut") return [0.26 * Math.sin(t * 2.6), 0.26 * Math.sin(t * 2.6), -0.2 * Math.sin(t * 2.6)];
  if (wer === "schuerze") return [0.06 * Math.sin(t * 1.5) + 0.07 * Math.sin(t * 8.4) * Math.max(0, Math.sin(t * 1.1)), 0, 0];
  if (wer === "wagen") return [0.045 * Math.sin(t * 2.3) - schwung * 0.05, 0.16 * Math.sin(t * 1.7), 0];
  return [0, 0, 0];
}

/**
 * Die bewegte 3D-Figur über den Einzelbildern (Stefan, 31.12.2026): Er dreht sich ruhig hin und her, schaut dem Zeiger nach, schwingt beim Scrollen nach und winkt mit der Hand.
 * `wer`: welcher Nello auftritt. Wechselt er, dreht sich die Figur einmal um sich selbst und steht als der andere da (Stefan, 31.12.2026: seine vier verkleideten Nellos).
 * `wandert`: Auf der KI-Seite geht er dabei ein Stück zur Seite und zurück. `satz` wechselt mit jedem Satz, dann federt er einmal. Ohne WebGL oder mit weniger Bewegung bleiben die Bilder stehen.
 */
export default function NelloRaum({ winkt, redet, satz, wandert, wer = "weiss", danach }: { winkt?: boolean; redet?: boolean; satz?: number; wandert?: boolean; wer?: Wer; /** wer als Nächstes kommt: wird schon geladen */ danach?: Wer }) {
  const cv = useRef<HTMLCanvasElement>(null), stand = useRef({ winkt, redet, stoss: 0, wer, danach });
  useEffect(() => { stand.current.winkt = winkt; stand.current.redet = redet; }, [winkt, redet]);
  useEffect(() => { stand.current.wer = wer; stand.current.danach = danach; }, [wer, danach]);
  useEffect(() => { if (satz !== undefined) stand.current.stoss = 1; }, [satz]);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const c = cv.current!, maus = { x: 0, y: 0, ab: -1e9 };
    let aus = false, uhr = 0, da = false, geladen = false, vorher = 0, t = 1.2, oben = window.scrollY, n: Awaited<ReturnType<typeof nello3d>> = null, lid = 1, zwinkern = 2.6, ist: Wer | null = null, dreher = 1, gewechselt = true, naechster: Wer = "weiss", sucht: Wer | null = null, geprueft = 0;
    const fehlt = new Set<Wer>();
    const dreh = new Feder(26, 8), twist = new Feder(20, 4.4), nick = new Feder(40, 8), hoch = new Feder(70, 7), arm = new Feder(60, 9), links = new Feder(34, 4), bx = new Feder(90, 17), by = new Feder(90, 17), stelle = new Feder(9, 5);
    const lauf = (jetzt: number) => {
      uhr = 0; if (aus || !da || !n || n.gl.isContextLost()) return;
      const dt = Math.max(0, Math.min((jetzt - vorher) / 1000, 0.04)), S = stand.current; vorher = jetzt; t += dt;
      const frei = 1 - Math.min(1, Math.max(0, 1 - (jetzt - maus.ab - 1400) / 900)), nah = 1 - frei; // folgt dem Zeiger, danach wieder von selbst
      const weg = wandert ? Math.sin(t * 0.42) : 0, gang = wandert ? Math.cos(t * 0.42) : 0;
      const zielD = frei * (0.36 * Math.sin(t * 0.62) + 0.12 * Math.sin(t * 1.31 + 1) + 0.16 * gang) + nah * maus.x * 0.62, zielN = frei * 0.05 * Math.sin(t * 0.8 + 0.6) + nah * maus.y * 0.2;
      const zug = Math.max(-1, Math.min(1, (window.scrollY - oben) / 34)); oben = window.scrollY;
      if (S.stoss) { hoch.v -= 0.62; S.stoss = 0; }
      hoch.v += zug * 0.35; nick.v += zug * 0.5;
      const soll = dreher >= 1 ? S.wer : null; // erst fertig drehen, dann der nächste Wechsel
      for (const w of [S.wer, S.danach]) if (w && !n.hat(w) && !fehlt.has(w) && !sucht) { sucht = w; n.laden(w).catch(() => { fehlt.add(w); }).finally(() => { sucht = null; }); }
      if (soll && soll !== ist && n.hat(soll)) { if (ist) { dreher = 0; gewechselt = false; hoch.v -= 0.5; naechster = soll; } else ist = soll; }
      if (dreher < 1) { dreher = Math.min(1, dreher + dt / 0.86); if (!gewechselt && dreher >= 0.5) { ist = naechster; gewechselt = true; geprueft = 0; hoch.v += 0.35; } }
      const e = dreher < 0.5 ? 4 * dreher ** 3 : 1 - (-2 * dreher + 2) ** 3 / 2, wende = dreher < 1 ? (e < 0.5 ? e : e - 1) * Math.PI : 0;
      const rede = S.redet ? Math.pow(Math.abs(Math.sin(t * 6.4)), 1.4) * (0.6 + 0.4 * Math.sin(t * 2.7)) : 0;
      const d = dreh.zu(zielD, dt), feder = hoch.zu(0.012 * Math.sin(t * 1.55) + rede * 0.022, dt);
      zwinkern -= dt; if (zwinkern < 0) zwinkern = Math.random() < 0.22 ? 0.32 : 2.4 + Math.random() * 3.4;
      lid += ((zwinkern < 0.13 ? 0 : 1) - lid) * (1 - Math.exp(-dt * 34));
      const a = arm.zu(S.winkt ? 1 : 0, dt), x = stelle.zu(weg * 0.085, dt);
      if (ist) n.malen({
        dreh: d + wende, twist: twist.zu(zielD * 0.55 - dreh.v * 0.1, dt), nick: nick.zu(zielN, dt), neig: -0.05 * Math.sin(t * 0.62 + 0.4) - 0.09 * dreh.v * 0.5 - (wandert ? 0.05 * gang : 0) + 0.05 * a,
        x, y: Math.sin(Math.min(1, dreher) * Math.PI) * 0.045 + 0.016 * Math.sin(t * 1.55 - 0.5) + Math.max(0, feder) * 0.5, stauch: Math.max(-0.16, Math.min(0.12, feder * 1.1)),
        armL: links.zu(0.16 * Math.sin(t * 1.55) - dreh.v * 0.22 + rede * 0.2, dt), armR: Math.max(0, a), wink: a * (0.05 + 0.3 * Math.sin(t * 9.2)) + (1 - a) * (0.09 * Math.sin(t * 1.55 + 1) - dreh.v * 0.16 + rede * 0.16),
        blickX: bx.zu(Math.max(-15, Math.min(15, zielD * 26)), dt), blickY: by.zu(nah * maus.y * 12, dt), lid,
        g: gelenke(ist, t, dreh.v, rede),
      }, ist);
      // Kommt der Stoff am Gerät nicht an, steht er schwarz da (iPhone, 01.01.2027): dann bleibt das Bild darunter stehen. Nachsehen beim ersten Bild, bei jedem Kostüm und danach jede Sekunde.
      if (ist && jetzt - geprueft > 1000) { geprueft = jetzt; if (!n.hell(ist)) { delete c.dataset.da; n = null; return; } }
      if (ist && !c.dataset.da) c.dataset.da = "1";
      uhr = requestAnimationFrame(lauf);
    };
    const los = () => { if (!uhr && da && n && !document.hidden) { vorher = performance.now(); oben = window.scrollY; uhr = requestAnimationFrame(lauf); } };
    const groesse = () => { const r = c.clientWidth, n = Math.round(r * Math.min(window.devicePixelRatio || 1, 2)); if (n && c.width !== n) c.width = c.height = n; };
    const laden = async () => {
      if (geladen) return; geladen = true; groesse();
      const neu = await nello3d(c, HALB).catch(() => null);
      if (!neu || aus) return;
      const erste = stand.current.wer; if (!(await neu.laden(erste).catch(() => false)) || aus) return;
      n = neu; los();
    };
    c.addEventListener("webglcontextlost", () => { delete c.dataset.da; n = null; });
    const weg = nahe(c, (nah) => { da = nah; if (da) { laden(); los(); } }, "600px"), ro = new ResizeObserver(groesse);
    ro.observe(c);
    const zeiger = (e: PointerEvent) => { if (!da || (e.pointerType !== "mouse" && !(e.target as Element).closest?.("button")?.contains(c))) return; const r = c.getBoundingClientRect(); maus.x = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / 520)); maus.y = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height * 0.38) / 460)); maus.ab = performance.now(); };
    window.addEventListener("pointermove", zeiger, { passive: true }); document.addEventListener("visibilitychange", los);
    return () => { aus = true; cancelAnimationFrame(uhr); weg(); ro.disconnect(); window.removeEventListener("pointermove", zeiger); document.removeEventListener("visibilitychange", los); };
  }, [wandert]);
  return <canvas ref={cv} className={s.raum} aria-hidden />;
}
