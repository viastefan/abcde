import { tief } from "@/lib/korn";
import { bahn, da, ein, feder, gerade, klemm, passt, setz, stil, teil, text, weich } from "./takt";
import { bau, haken, klein, roh, wort, zone, type Bau } from "./teile";
import s from "./spots.module.css";

const HASH = "d86573 4e0acc ffb3bf b8328b 929d88 a71c04 30e9d2 6bf518 c4470a 1f09ab e27c40 5ad913".split(" "), UHR = "06:02 09:30 14:02 06:00 10:15 13:30 17:01 19:00 05:58 09:00 13:02 06:01".split(" "), R = 186;
const wirr = (ziel: string, fest: number, t: number) => { let h = ""; for (let i = 0; i < ziel.length; i++) h += ziel[i] === " " || i < fest ? ziel[i] : "0123456789abcdef"[Math.floor(Math.abs(Math.sin(i * 91.7 + Math.floor(t * 22) * 17.3)) * 16)]; return h; };

/**
 * Protokoll als Spot (Stefan, 02.01.2027: „viel geiler"): Die Einträge laufen auf einer Trommel durch einen hellen Rahmen. Wer hindurch ist, hat seinen Haken und seine Prüfsumme.
 * Dann fällt die Trommel zu einem Stapel zusammen, daraus wird das Arbeitsprotokoll, das Schloss schnappt zu.
 */
export const protokoll: Bau = ({ kern, x, hoch }) => {
  const Z = zone(hoch), y0 = Z.y0, W = hoch ? 104 : 132, art = [x.start, x.pause, x.ende, x.start, x.pause, x.ende, x.start, x.ende, x.start, x.pause, x.ende, x.start];
  const e = bau(kern, {
    band: `<div class="${s.trommel}" style="--tb:${hoch ? 470 : 520}px">${UHR.map((z, i) => `<div data-z><div class="${s.zeile}"><span data-ok style="display:grid">${haken(38)}</span><time>${z}</time><span>${roh(art[i])}</span><code></code></div></div>`).join("")}<u></u></div>`,
    blatt: `<div class="${s.blatt}"><h4>${roh(x.proto)}</h4>${([[x.start, "06:02"], [x.pause, "09:30"], [x.ende, "14:02"]] as const).map(([a, b]) => `<p data-p><span>${roh(a)}</span><b>${b}</b></p>`).join("")}<p data-p style="font-size:34px;border-top:3px solid #17181b;margin-top:26px;padding-top:22px;letter-spacing:-.05em"><b>7 h 30 min</b></p></div>`,
    schloss: `<div class="${s.schloss}"><svg viewBox="0 0 100 100" fill="none"><path data-buegel d="M30 46V30a20 20 0 0 1 40 0v16" stroke="#fff" stroke-width="9" stroke-linecap="round"/><rect x="16" y="44" width="68" height="50" rx="15" fill="#fff"/><circle cx="50" cy="66" r="6.5" fill="#1a3fd0"/><path d="M50 68v10" stroke="#1a3fd0" stroke-width="6" stroke-linecap="round"/></svg></div>`,
    stoss: `<div class="${s.ring}" style="background:none;box-shadow:inset 0 0 0 4px #fff"></div>`,
    hash: `<span class="${s.kleintext}" style="font:520 ${hoch ? 26 : 28}px ui-monospace,Menlo,monospace;color:rgb(255 255 255 / .88);letter-spacing:.01em"></span>`, titel: klein(x.pruef), w1: wort(x.stimmt, W), w2: wort(x.alles, W),
  });
  const trommel = e.band.firstElementChild as HTMLElement, z = [...trommel.querySelectorAll<HTMLElement>("[data-z]")], haken2 = z.map((el) => el.querySelector<HTMLElement>("[data-ok]")!), code = z.map((el) => el.querySelector<HTMLElement>("code")!), rahmen = trommel.querySelector<HTMLElement>("u")!;
  const p = [...e.blatt.querySelectorAll<HTMLElement>("[data-p]")], buegel = e.schloss.querySelector<SVGElement>("[data-buegel]")!, hash = e.hash.firstElementChild as HTMLElement;
  return {
    farben: tief(2.4, 0.4, 1.2, 1.7),
    setzen(t) {
      // Die Trommel dreht sich durch den Rahmen und läuft aus
      const an = teil(t, 0.05, 1.2), eng = teil(t, 5.0, 5.85, weich), lauf = bahn(t, [[0.1, -38], [5.0, 242, (v) => 1 - (1 - v) * (1 - v)]]), d = teil(t, 0.1, 5.0, gerade);
      setz(e.band, { x: (hoch ? 0 : 14) * (1 - eng), y: y0 + 10 + (1 - an) * 90, z: -60 * (1 - an), ry: (-20 + 8 * d) * (1 - eng), rz: (-6 + 2 * d) * (1 - eng), s: (hoch ? 0.84 : 0.9) * (0.9 + 0.1 * an) * (1 - 0.14 * eng), o: teil(t, 0.05, 0.5) * (1 - teil(t, 5.6, 5.95)) });
      stil(rahmen, "transform", `translateZ(${(R + 2) * (1 - eng)}px)`); stil(rahmen, "opacity", (1 - eng).toFixed(2));
      z.forEach((el, i) => {
        let a = (i * 30 - lauf) % 360; if (a > 180) a -= 360; if (a < -180) a += 360;
        const vorn = Math.cos((a * Math.PI) / 180), ok = feder(klemm((10 - a) / 26)), nah = klemm(1 - Math.abs(a) / 24);
        stil(el, "transform", `rotateX(${(-a * (1 - eng)).toFixed(2)}deg) translateZ(${(R * (1 - eng)).toFixed(1)}px) translateY(${(eng * (a / 30) * 9).toFixed(1)}px) scale(${(1 + 0.045 * nah * (1 - eng) - eng * Math.min(0.2, Math.abs(a) / 400)).toFixed(4)})`);
        stil(el, "opacity", (klemm(vorn * 2.4 + 0.12) * (eng > 0 ? klemm(1 - (Math.abs(a) - 60) / 30 * eng) : 1)).toFixed(3));
        stil(haken2[i], "transform", `scale(${ok.toFixed(3)})`); text(code[i], wirr(HASH[i], a < 2 ? 6 : 0, t));
      });
      // Das Blatt
      const b = teil(t, 5.45, 6.4), nah = teil(t, 6.6, 8.2, weich), kipp = teil(t, 8.35, 9.2, weich);
      setz(e.blatt, { x: -(hoch ? 0 : 236) * kipp, y: y0 + 8 + (1 - b) * 110 + (hoch ? -70 : 0) * kipp, rx: (1 - b) * 46 + 8 * kipp, ry: 26 * kipp - 6 * (1 - nah), rz: -5 * kipp, s: (hoch ? 0.82 : 0.8) * (0.7 + 0.3 * b) * (1 + 0.1 * nah) * (1 - 0.24 * kipp), o: teil(t, 5.45, 5.8) * (1 - teil(t, hoch ? 8.7 : 10.7, hoch ? 9.1 : 11.1, weich)), b: teil(t, 10.7, 11.1) * 8 });
      p.forEach((el, i) => { const w = teil(t, 6.15 + i * 0.32, 6.85 + i * 0.32); stil(el, "opacity", w.toFixed(3)); stil(el, "transform", `translateX(${((1 - w) * 46).toFixed(1)}px)`); });
      // Das Schloss schnappt zu
      const c = teil(t, 8.7, 9.45, feder), zu = teil(t, 9.75, 10.05, ein), ruck = Math.sin(klemm((t - 10.02) / 0.3) * Math.PI), sx = hoch ? 0 : 168, sw = teil(t, 10.95, 11.3, ein);
      setz(e.schloss, { x: sx, y: y0 - 30 + 7 * ruck, s: (hoch ? 0.92 : 0.98) * (0.4 + 0.6 * c) * (1 - 0.05 * ruck) + 0.4 * sw, rz: (1 - c) * -24, o: teil(t, 8.7, 8.95) * (1 - teil(t, 11.0, 11.3)), b: sw * 16 });
      buegel.setAttribute("transform", `translate(0 ${(-13 * (1 - zu)).toFixed(2)})`);
      setz(e.stoss, { x: sx, y: y0 - 18, s: 0.5 + 2.6 * teil(t, 10.02, 10.9), o: t > 10.02 ? 0.75 * (1 - teil(t, 10.05, 10.85)) : 0 });
      text(hash, wirr(HASH.slice(0, 3).join(" "), Math.floor(20 * teil(t, 9.9, 10.75, gerade)), t)); setz(e.hash, { x: sx, y: y0 + 118, o: da(t, 9.2, 9.6, 10.95, 11.25) }); setz(e.titel, { x: sx, y: y0 - 168, o: hoch ? 0 : da(t, 9.2, 9.6, 10.95, 11.25) });
      const w = (el: HTMLElement, a: number, c2: number) => { const i = teil(t, a, a + 0.6), o = teil(t, c2, c2 + 0.4, ein); setz(el, { y: y0 + (1 - i) * 90 - o * 90, o: teil(t, a, a + 0.3) * (1 - teil(t, c2 + 0.1, c2 + 0.4)), b: (1 - i) * 14 + o * 14, s: passt(el, Z.b) * (0.96 + 0.06 * teil(t, a, c2, gerade)) }); };
      w(e.w1, 11.25, 12.5); w(e.w2, 12.75, 14.35);
    },
  };
};
