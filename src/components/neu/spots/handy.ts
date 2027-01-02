import { orbit } from "@/lib/korn";
import { bahn, ein, feder, gerade, klemm, setz, stil, teil, weich } from "./takt";
import { worte } from "./b";
import { bau, haken, roh, schirm, telY, telefon, wort, zeichen, zone, type Bau } from "./teile";
import s from "./spots.module.css";

const REIHE = ["voll-plan", "voll-team", "voll-heute", "voll-objekte", "zettel"];

/**
 * Die App für unterwegs (Stefan, 02.01.2027: wieder über den ganzen Streifen): fünf Ansichten nebeneinander wie ein Stapel Karten zum Durchblättern, außen und unten vom Rand geschnitten.
 * Dann bleibt eine stehen, blättert durch die App, Mitteilungen springen daneben auf. Zum Schluss das Zeichen der App und drei Worte.
 */
export const handy: Bau = ({ kern, x, hoch }) => {
  const Z = zone(hoch), y0 = Z.y0, W = hoch ? 112 : 168, K = hoch ? 0.72 : 0.86, D = hoch ? 196 : 292, G2 = hoch ? 0.98 : 1.24;
  const chip = (v: string, bild: boolean) => `<div class="${s.marke}" style="box-shadow:0 26px 44px -22px rgb(30 50 140 / .5)">${bild ? `<img src="/icons/icon-192.png?v=101" alt="" style="width:36px;height:36px;border-radius:10px">` : haken(36)}<b>${roh(v)}</b></div>`;
  const e = bau(kern, { ...Object.fromEntries(REIHE.map((n, i) => [`t${i}`, telefon([n])])), gross: telefon(["voll-heute", "schicht", "voll-objekte", "voll-team"]), c0: chip(x.gestartet, true), c1: chip(x.bestaetigt, false), c2: chip(x.frei, false), w1: wort(x.plan, W), w2: wort(x.zeiten, W), w4: wort(x.tasche, hoch ? 60 : 108), app: zeichen } as Record<string, string>);
  return {
    farben: orbit(1.3, 0.4, 0.2, 1.5),
    setzen(t) {
      // 1 · Durchblättern
      const f = bahn(t, [[0.2, 0.5], [1.7, 1], [2.3, 1], [3.0, 2], [3.5, 2], [4.2, 3], [4.7, 3], [5.5, 2]]), weg = teil(t, 6.0, 6.8, ein), yk = telY(hoch, K * 1.12, 8);
      REIHE.forEach((_, i) => {
        const o = i - f, ab = Math.abs(o), an = teil(t, 0.1 + i * 0.1, 1.4 + i * 0.1), vorn = klemm(1 - ab), seite = Math.sign(o) * Math.min(ab, 1) + Math.sign(o) * Math.max(0, ab - 1) * 0.62;
        setz(e[`t${i}`], { x: seite * D * (1 + 0.5 * weg), y: yk + (K * (1 - vorn) * 0.12 * 326) + (1 - an) * 460 + (i === 2 ? 0 : weg * 90), z: -Math.min(ab, 2.2) * 150, ry: -klemm(ab) * Math.sign(o) * 44, s: K * (1 + 0.12 * vorn), o: i === 2 ? (t < 6.2 ? 1 : 0) : klemm(3.2 - ab) * (1 - weg), b: i === 2 ? 0 : weg * 8 });
        stil(e[`t${i}`], "z-index", String(20 - Math.round(ab * 4))); schirm(e[`t${i}`], 0, (t * 0.22 + i * 0.27) % 1);
      });
      // 2 · Eine bleibt, blättert, Mitteilungen springen auf
      const g = teil(t, 6.2, 7.2, weich), geht = teil(t, 10.6, 11.2, ein), d = teil(t, 6.2, 11.2, gerade), gr = K * 1.12 + (G2 - K * 1.12) * g;
      setz(e.gross, { x: 8 * Math.sin(t * 0.9) * g, y: telY(hoch, gr, 8) - geht * 40, rx: 6 * g, ry: (-14 + 26 * d) * g, rz: (2 - 4 * d) * g, s: gr * (1 - 0.6 * geht), o: t >= 6.2 ? 1 - teil(t, 10.85, 11.2) : 0, b: geht * 10 });
      schirm(e.gross, teil(t, 7.4, 7.95, weich) + teil(t, 8.5, 9.05, weich) + teil(t, 9.6, 10.15, weich), bahn(t, [[6.2, 0], [8.4, 1, gerade], [8.41, 0], [11, 1, gerade]]));
      ([[7.55, -1, -118], [8.65, 1, -30], [9.75, -1, 60]] as const).forEach(([a, seite, dy], i) => {
        const c = teil(t, a, a + 0.6, feder), X = hoch ? seite * 130 : seite * 274, Y = y0 + dy + (hoch ? 10 : 0);
        setz(e[`c${i}`], { x: X + (1 - c) * seite * 50, y: Y, z: 150, rz: seite * (3 - 3 * c), s: (hoch ? 0.94 : 1) * c * (1 - 0.3 * geht), o: t > a ? 1 - teil(t, 10.55, 10.9) : 0, b: geht * 8 });
      });
      // 3 · Das Zeichen, drei Worte
      const z = teil(t, 10.95, 11.6, feder), zw = teil(t, 12.0, 12.35, ein); setz(e.app, { y: y0, s: z * (hoch ? 1 : 1.25) + zw * 0.4, ry: (1 - z) * -120, o: t > 10.95 ? 1 - teil(t, 12.05, 12.35) : 0, b: zw * 12 });
      worte(e.w1, t, 12.15, 12.6, y0, Z.b); worte(e.w2, t, 12.75, 13.2, y0, Z.b); worte(e.w4, t, 13.35, 14.5, y0, Z.b);
    },
  };
};
