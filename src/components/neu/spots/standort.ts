import { tief } from "@/lib/korn";
import { ein, feder, gerade, klemm, passt, setz, stil, teil, text, weich } from "./takt";
import { bau, haken, klein, roh, wort, zone, type Bau } from "./teile";
import { worte } from "./b";
import s from "./spots.module.css";

const MOMENT = [8.9, 10.0, 11.1];
// Weg auf der Karte (1290 × 1050), endet am Objekt
const WEG = "M250 905 C 330 800, 300 700, 420 660 S 560 720, 640 640 S 610 520, 645 470";

/**
 * Standort als Spot (Stefan, 02.01.2027: wieder über den ganzen Streifen, nicht im Kasten): Die Karte ist der Streifen selbst, in Blau, von Rand zu Rand. Der Blick fliegt den Weg entlang zum Objekt und richtet sich auf, die Nadel fällt,
 * der Umkreis bestätigt. Danach leuchtet die Karte nur in drei Momenten auf: Start, Pause, Ende. Dazwischen ist sie dunkel: nichts. Keine Ortung im Hintergrund.
 */
export const standort: Bau = ({ kern, flaeche, x, hoch }) => {
  const Z = zone(hoch), y0 = Z.y0, W = hoch ? 112 : 168, yk = y0 + 46, UHR = ["06:02", "09:30", "14:02"];
  const hinten = bau(flaeche, { welt: `<div class="${s.welt}"><svg viewBox="0 0 1290 1050" fill="none" style="position:absolute;inset:0;width:100%;height:100%"><path d="${WEG}" stroke="rgb(8 30 120 / .5)" stroke-width="26" stroke-linecap="round" data-weg0 pathLength="1" stroke-dasharray="1"/><path d="${WEG}" stroke="#fff" stroke-width="14" stroke-linecap="round" data-weg pathLength="1" stroke-dasharray="1"/></svg><div class="${s.ring}" data-ring style="position:absolute;left:495px;top:320px"></div><div class="${s.punkt}" data-punkt style="position:absolute;left:-17px;top:-17px"></div></div>` });
  const e = bau(kern, {
    stift: `<div class="${s.stift}"><i></i></div>`, push: `<div class="${s.push}" style="width:${hoch ? 540 : 590}px"><span data-ok style="flex:none">${haken(66)}</span><span><b>${roh(x.ort)}<time data-m></time></b><small data-satz></small></span></div>`,
    ...Object.fromEntries([x.start, x.pause, x.ende].flatMap((n, i) => [[`m${i}`, wort(n, W)], [`z${i}`, klein(UHR[i])], [`w${i}`, `<div class="${s.ring}" style="background:none;box-shadow:inset 0 0 0 3px #fff"></div>`]])),
    d1: wort(x.dazwischen, W * (hoch ? 0.78 : 0.62)), d2: wort(x.nichts, W * (hoch ? 0.78 : 0.62), "rgb(255 255 255 / .62)"),
  } as Record<string, string>);
  const q = <T extends Element>(k: string) => hinten.welt.querySelector<T>(k)!, weg = q<SVGPathElement>("[data-weg]"), weg0 = q<SVGPathElement>("[data-weg0]"), punkt = q<HTMLElement>("[data-punkt]"), ring = q<HTMLElement>("[data-ring]");
  const ok = e.push.querySelector<HTMLElement>("[data-ok]")!, meter = e.push.querySelector<HTMLElement>("[data-m]")!, satz = e.push.querySelector<HTMLElement>("[data-satz]")!, lang = weg.getTotalLength() || 1, E = weg.getPointAtLength(lang);
  return {
    farben: tief(1.1, 2.2, 5.4, 2.2),
    setzen(t) {
      // 1 · Der Flug über die Karte zum Objekt
      const an = teil(t, 0, 1.4), p = 0.12 + 0.88 * teil(t, 0.5, 4.3, weich), nah = teil(t, 3.9, 5.5, weich), P = weg.getPointAtLength(lang * p), auf = teil(t, 8.2, 9.0, weich);
      const fx = P.x + (E.x - P.x) * nah + (1 - nah) * 90, fy = P.y + (E.y - P.y) * nah - (1 - nah) * 90, gr = (hoch ? 1.5 : 1.55) + 0.35 * nah + 0.1 * teil(t, 5.5, 8.2, gerade) - 0.35 * auf + 0.12 * teil(t, 8.9, 15, gerade), rx = 52 - 36 * nah + 10 * auf, rz = -24 + 20 * p + 6 * teil(t, 5, 15, gerade);
      const w = (rz * Math.PI) / 180, n = (rx * Math.PI) / 180, kx = (645 - fx) * gr, ky = (525 - fy) * gr, X = kx * Math.cos(w) - ky * Math.sin(w), Y = kx * Math.sin(w) + ky * Math.cos(w);
      const blitz = MOMENT.reduce((v, a) => Math.max(v, t >= a ? 1 - teil(t, a + 0.1, a + 1.0, weich) : 0), 0), matt = teil(t, 8.2, 8.8, weich), aus = teil(t, 12.1, 12.6, weich);
      setz(hinten.welt, { x: X, y: yk + Y * Math.cos(n) + (1 - an) * 90, z: Y * Math.sin(n) - (1 - an) * 420, rx, rz, s: gr, o: an * (1 - matt * (0.62 - 0.55 * blitz)) * (1 - 0.5 * aus) * (1 - teil(t, 14.5, 15)) });
      for (const el of [weg, weg0]) { stil(el as unknown as HTMLElement, "stroke-dashoffset", (1 - p).toFixed(4)); stil(el as unknown as HTMLElement, "opacity", (1 - teil(t, 7.9, 8.5)).toFixed(2)); }
      stil(punkt, "opacity", (1 - teil(t, 8.0, 8.5)).toFixed(2)); stil(punkt, "transform", `translate(${P.x.toFixed(1)}px,${P.y.toFixed(1)}px)`); const r = teil(t, 4.75, 5.6, feder); stil(ring, "transform", `scale(${(r * (0.82 + 0.05 * Math.sin(t * 4))).toFixed(3)})`); stil(ring, "opacity", (r * (1 - matt)).toFixed(2));
      const st = teil(t, 4.25, 4.95, feder), fort = teil(t, 8.0, 8.5, ein); setz(e.stift, { y: yk - 62 - (1 - st) * 420 - fort * 60, z: 90, s: 1.15 * (1 - 0.3 * fort), o: teil(t, 4.25, 4.45) * (1 - fort) });
      const c = teil(t, 0.9, 1.8, feder); text(satz, t > 5.0 ? x.bestaetigt : x.weg); text(meter, `${Math.round(430 - 422 * teil(t, 0.5, 4.3, weich))} m`); stil(ok, "transform", `scale(${teil(t, 5.0, 5.55, feder).toFixed(3)})`); stil(ok, "margin-left", `${(-84 * (1 - teil(t, 4.95, 5.4))).toFixed(1)}px`);
      setz(e.push, { y: Z.oben + (hoch ? 50 : 52) - (1 - c) * 70 - fort * 90, z: 130, s: (hoch ? 0.94 : 0.92) * (0.86 + 0.14 * c) * (1 + 0.04 * Math.sin(klemm((t - 5.0) / 0.5) * Math.PI)), rx: (1 - c) * -34, o: teil(t, 0.9, 1.2) * (1 - fort) });
      // 2 · Drei Momente, jeder leuchtet einmal über das ganze Feld
      MOMENT.forEach((a, i) => {
        worte(e[`m${i}`], t, a, a + 0.72, y0 - 12, Z.b); setz(e[`z${i}`], { y: y0 + W * 0.5 + 14, s: 1.35, o: teil(t, a + 0.12, a + 0.4) * (1 - teil(t, a + 0.72, a + 0.98)) });
        const v = teil(t, a, a + 1.1, gerade); setz(e[`w${i}`], { y: y0 - 6, s: 0.5 + 4.6 * v, o: t >= a && v < 1 ? 0.85 * (1 - v) : 0 });
      });
      // 3 · Dazwischen nichts
      const i = teil(t, 12.25, 12.9), j = teil(t, 12.8, 13.4), o = teil(t, 14.2, 14.7, ein), fg = hoch ? passt(e.d1, Z.b) : Math.min(1, Z.b / Math.max(1, e.d1.offsetWidth + e.d2.offsetWidth + 20)), breit = ((e.d1.offsetWidth + e.d2.offsetWidth) / 2) * fg + 6;
      setz(e.d1, { x: hoch ? 0 : -breit + (e.d1.offsetWidth * fg) / 2, s: fg, y: y0 - (hoch ? 48 : 0) + (1 - i) * 80, o: i * (1 - o), b: (1 - i) * 12 + o * 12 }); setz(e.d2, { x: hoch ? 0 : breit - (e.d2.offsetWidth * fg) / 2, s: fg, y: y0 + (hoch ? 48 : 0), o: j * (1 - o), b: (1 - j) * 20 + o * 12 });
    },
  };
};
