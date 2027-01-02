import { tief } from "@/lib/korn";
import { bahn, ein, feder, gerade, klemm, passt, setz, stil, teil, text, weich } from "./takt";
import { bau, haken, roh, wort, zone, type Bau } from "./teile";
import s from "./spots.module.css";

const mix = (a: number, b: number, k: number) => a + (b - a) * k, MARKEN = [0, 0.433, 1], WANN = [9.4, 10.5, 11.6];
// Weg auf der Karte (1290 × 1050), endet am Objekt
const WEG = "M250 905 C 330 800, 300 700, 420 660 S 560 720, 640 640 S 610 520, 645 470";

/**
 * Standort als Spot (Stefan, 02.01.2027: kleiner, besser): Eine Karte wie in der App, der Blick folgt dem Weg zum Objekt, die Nadel fällt, der Umkreis bestätigt.
 * Danach der Tag als Linie: nur an Start, Pause und Ende wird geprüft, dazwischen ist sie leer. Keine Ortung im Hintergrund.
 */
export const standort: Bau = ({ kern, x, hoch }) => {
  const Z = zone(hoch), y0 = Z.y0, W = hoch ? 104 : 132, KB = hoch ? 500 : 600, KH = hoch ? 306 : 366, ky = y0 + 30;
  const e = bau(kern, {
    karte: `<div class="${s.kartenfeld}" style="width:${KB}px;height:${KH}px"><div class="${s.karte3}" data-welt><svg viewBox="0 0 1290 1050" fill="none" style="position:absolute;inset:0;width:100%;height:100%"><path d="${WEG}" stroke="#fff" stroke-width="22" stroke-linecap="round" data-weg0 pathLength="1" stroke-dasharray="1"/><path d="${WEG}" stroke="#1f7af0" stroke-width="13" stroke-linecap="round" data-weg pathLength="1" stroke-dasharray="1"/></svg><div class="${s.punkt}" data-punkt style="position:absolute;left:-17px;top:-17px"></div><div class="${s.ring}" data-ring style="position:absolute;left:495px;top:320px"></div></div></div>`,
    stift: `<div class="${s.stift}"><i></i></div>`, push: `<div class="${s.push}" style="width:${hoch ? 540 : 590}px"><span data-ok style="flex:none">${haken(66)}</span><span><b>${roh(x.ort)}<time data-m></time></b><small data-satz></small></span></div>`,
    linie: `<div class="${s.tagweg}" style="--bb:${hoch ? 430 : 600}px"><i></i><u data-lauf></u>${([[x.start, "06:02"], [x.pause, "09:30"], [x.ende, "14:02"]] as const).map(([n, z], i) => `<span data-m style="left:${MARKEN[i] * 100}%"><em></em><b>${roh(n)}</b><time>${z}</time></span>`).join("")}</div>`,
    d1: wort(x.dazwischen, W * (hoch ? 0.8 : 0.6)), d2: wort(x.nichts, W * (hoch ? 0.8 : 0.6), "rgb(255 255 255 / .62)"),
  });
  const q = <T extends Element>(k: string) => e.karte.querySelector<T>(k)!, welt = q<HTMLElement>("[data-welt]"), weg = q<SVGPathElement>("[data-weg]"), weg0 = q<SVGPathElement>("[data-weg0]"), punkt = q<HTMLElement>("[data-punkt]"), ring = q<HTMLElement>("[data-ring]");
  const ok = e.push.querySelector<HTMLElement>("[data-ok]")!, meter = e.push.querySelector<HTMLElement>("[data-m]")!, satz = e.push.querySelector<HTMLElement>("[data-satz]")!, lang = weg.getTotalLength() || 1, lauf = e.linie.querySelector<HTMLElement>("[data-lauf]")!, marken = [...e.linie.querySelectorAll<HTMLElement>("[data-m]")];
  return {
    farben: tief(1.1, 2.2, 5.4, 2.2),
    setzen(t) {
      // 1 · Die Karte, der Blick folgt dem Weg
      const an = teil(t, 0.05, 1.3), p = teil(t, 0.7, 4.3, weich), nah = teil(t, 4.0, 5.6, weich), fort = teil(t, 8.2, 8.9, ein), d = teil(t, 0, 8.4, gerade);
      const P = weg.getPointAtLength(lang * p), E = weg.getPointAtLength(lang), g = mix(0.66, 1.02, nah) + 0.06 * teil(t, 5.6, 8.2, gerade), fx = mix(P.x, E.x, nah), fy = mix(P.y, E.y, nah);
      stil(welt, "transform", `translate(${Math.min(0, Math.max(KB - 1290 * g, KB / 2 - fx * g)).toFixed(1)}px,${Math.min(0, Math.max(KH - 1050 * g, KH / 2 - fy * g)).toFixed(1)}px) scale(${g.toFixed(4)})`);
      setz(e.karte, { y: ky + (1 - an) * 170 - fort * 40, rx: 20 - 13 * d + (1 - an) * 30, ry: -15 + 21 * d, rz: 3 - 4 * d, s: (0.86 + 0.14 * an) * (1 - 0.3 * fort), o: teil(t, 0.05, 0.5) * (1 - teil(t, 8.35, 8.9)), b: fort * 12 });
      for (const w of [weg, weg0]) stil(w as unknown as HTMLElement, "stroke-dashoffset", (1 - p).toFixed(4));
      stil(punkt, "transform", `translate(${P.x.toFixed(1)}px,${P.y.toFixed(1)}px)`); const r = teil(t, 4.75, 5.6, feder); stil(ring, "transform", `scale(${(r * (0.6 + 0.05 * Math.sin(t * 4))).toFixed(3)})`); stil(ring, "opacity", r.toFixed(2));
      const st = teil(t, 4.25, 4.95, feder); setz(e.stift, { y: ky - 42 - (1 - st) * 260, z: 70, s: 0.86, o: teil(t, 4.25, 4.5) * (1 - teil(t, 8.3, 8.7)) });
      const c = teil(t, 1.0, 1.9, feder); text(satz, t > 5.0 ? x.bestaetigt : x.weg); text(meter, `${Math.round(430 - 422 * p)} m`); stil(ok, "transform", `scale(${teil(t, 5.0, 5.55, feder).toFixed(3)})`); stil(ok, "margin-left", `${(-84 * (1 - teil(t, 4.95, 5.4))).toFixed(1)}px`);
      setz(e.push, { y: Z.oben + (hoch ? 44 : 40) - (1 - c) * 60 - fort * 60, z: 130, s: (hoch ? 0.84 : 0.72) * (0.86 + 0.14 * c) * (1 + 0.04 * Math.sin(klemm((t - 5.0) / 0.5) * Math.PI)), rx: (1 - c) * -34, o: teil(t, 1.0, 1.3) * (1 - teil(t, 8.2, 8.6)) });
      // 2 · Der Tag als Linie: geprüft wird nur an drei Stellen
      const li = teil(t, 9.0, 9.6), lw = teil(t, 12.0, 12.45, ein), wo = bahn(t, [[9.4, 0], [9.75, 0], [10.5, MARKEN[1]], [10.85, MARKEN[1]], [11.6, 1]]);
      setz(e.linie, { y: y0 + 6 + (1 - li) * 70 - lw * 80, o: teil(t, 9.0, 9.4) * (1 - lw), b: lw * 12 }); stil(lauf, "left", `${(wo * 100).toFixed(2)}%`);
      marken.forEach((el, i) => { stil(el, "--p", teil(t, WANN[i], WANN[i] + 0.5, feder).toFixed(3)); stil(el, "--w", teil(t, WANN[i], WANN[i] + 1.0).toFixed(3)); stil(el, "--an", t > WANN[i] ? "1" : "0"); });
      // 3 · Dazwischen nichts
      const i = teil(t, 12.35, 13.0), j = teil(t, 12.9, 13.5), o = teil(t, 14.2, 14.7, ein), fg = hoch ? passt(e.d1, Z.b) : Math.min(1, Z.b / Math.max(1, e.d1.offsetWidth + e.d2.offsetWidth + 20)), breit = ((e.d1.offsetWidth + e.d2.offsetWidth) / 2) * fg + 6;
      setz(e.d1, { x: hoch ? 0 : -breit + (e.d1.offsetWidth * fg) / 2, s: fg, y: y0 - (hoch ? 48 : 0) + (1 - i) * 80, o: i * (1 - o), b: (1 - i) * 12 + o * 12 }); setz(e.d2, { x: hoch ? 0 : breit - (e.d2.offsetWidth * fg) / 2, s: fg, y: y0 + (hoch ? 48 : 0), o: j * (1 - o), b: (1 - j) * 20 + o * 12 });
      void gerade;
    },
  };
};
