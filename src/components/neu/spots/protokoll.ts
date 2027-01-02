import { tief } from "@/lib/korn";
import { bahn, da, ein, feder, gerade, klemm, passt, setz, stil, teil, text, weich } from "./takt";
import { bau, haken, klein, roh, wort, zone, type Bau } from "./teile";
import s from "./spots.module.css";

const HASH = "d86573 4e0acc ffb3bf b8328b 929d88 a71c04 30e9d2 6bf518 c4470a 1f09ab e27c40 5ad913".split(" "), UHR = "06:02 09:30 14:02 06:00 10:15 13:30 17:01 19:00 05:58 09:00 13:02 06:01 07:45".split(" ");
const BAHNEN = 9, JE = 6, TAKT = 346, HOCH = 102, MITTE = 4, AN = [0.45, 2.15, 3.85];
const wirr = (ziel: string, fest: number, t: number) => { let h = ""; for (let i = 0; i < ziel.length; i++) h += ziel[i] === " " || i < fest ? ziel[i] : "0123456789abcdef"[Math.floor(Math.abs(Math.sin(i * 91.7 + Math.floor(t * 22) * 17.3)) * 16)]; return h; };
const HAKEN = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.4l2.3 2.3 4.7-5"/></svg>';

/**
 * Protokoll als Spot (Stefan, 02.01.2027: „sieht komisch aus", Grafik über den ganzen Streifen): Bänder aus Einträgen ziehen schräg durch das ganze Feld, gegeneinander, von Rand zu Rand. In der Mitte kommen Start, Pause und Ende
 * nacheinander groß vorbei und bekommen Haken und Prüfsumme. Daraus wird die Arbeitszeit, das Schloss schnappt zu, und die Welle hakt beim Hinauslaufen jeden Eintrag an der Wand ab.
 */
export const protokoll: Bau = ({ kern, flaeche, x, hoch }) => {
  const Z = zone(hoch), y0 = Z.y0, W = hoch ? 104 : 140, arten = [x.start, x.pause, x.ende];
  const hinten = bau(flaeche, { wand: `<div class="${s.wand}">${Array.from({ length: BAHNEN }, (_, b) => `<div data-b>${Array.from({ length: JE }, (_, i) => { const n = b * 5 + i * 7; return `<div class="${s.glasz}" data-p><i><b>${HAKEN}</b></i><time>${UHR[n % UHR.length]}</time><span>${roh(arten[(b + i) % 3])}</span><code>${HASH[n % HASH.length]}</code></div>`; }).join("")}</div>`).join("")}</div>` });
  const e = bau(kern, {
    ...Object.fromEntries(arten.map((n, i) => [`f${i}`, `<div class="${s.zeile}" style="box-shadow:0 46px 70px -34px rgb(6 6 60 / .85)"><span data-ok style="display:grid">${haken(42)}</span><time>${UHR[i]}</time><span>${roh(n)}</span><code></code></div>`])),
    zeit: wort("7 h 30 min", hoch ? 112 : 168), zt: klein(x.proto),
    schloss: `<div class="${s.schloss}"><svg viewBox="0 0 100 100" fill="none"><path data-buegel d="M30 46V30a20 20 0 0 1 40 0v16" stroke="#fff" stroke-width="9" stroke-linecap="round"/><rect x="16" y="44" width="68" height="50" rx="15" fill="#fff"/><circle cx="50" cy="66" r="6.5" fill="#1a3fd0"/><path d="M50 68v10" stroke="#1a3fd0" stroke-width="6" stroke-linecap="round"/></svg></div>`,
    stoss: `<div class="${s.ring}" style="background:none;box-shadow:inset 0 0 0 3px #fff"></div>`,
    hash: `<div class="${s.marke}" style="height:${hoch ? 62 : 70}px;padding:0 ${hoch ? 26 : 32}px;border-radius:35px"><b style="font:560 ${hoch ? 27 : 32}px ui-monospace,Menlo,monospace;letter-spacing:.01em;color:#1a56d8"></b></div>`, titel: klein(x.pruef), w1: wort(x.stimmt, W), w2: wort(x.alles, W),
  } as Record<string, string>);
  const bahnen = [...hinten.wand.querySelectorAll<HTMLElement>("[data-b]")], pillen = bahnen.map((b) => [...b.querySelectorAll<HTMLElement>("[data-p]")]), q = (i: number, k: string) => e[`f${i}`].querySelector<HTMLElement>(k)!;
  const fok = arten.map((_, i) => [q(i, "[data-ok]"), q(i, "code")] as const), buegel = e.schloss.querySelector<SVGElement>("[data-buegel]")!, hash = e.hash.querySelector("b")!;
  stil(bahnen[MITTE], "visibility", "hidden"); // die Spur, auf der die großen Einträge fahren
  return {
    farben: tief(2.4, 0.4, 1.2, 1.7),
    setzen(t) {
      // Die Wand: neun Bänder, jedes zweite fährt andersherum
      const an = teil(t, 0, 1.5), ruhig = teil(t, 5.5, 6.1, weich) * (1 - 0.5 * teil(t, 9.05, 9.8, weich) * (1 - teil(t, 10.7, 11.3, weich))), rz = -12 + 3 * teil(t, 0, 15, gerade), g = (hoch ? 0.94 : 1.02) + 0.1 * teil(t, 0, 15, gerade), my = y0 + 20;
      setz(hinten.wand, { y: my, rz, s: g, o: teil(t, 0, 0.5) * (1 - 0.66 * ruhig) * (1 - teil(t, 14.5, 15)) });
      const welle = t > 9.05 ? teil(t, 9.05, 10.5, gerade) * 760 : -1;
      bahnen.forEach((el, b) => {
        const seite = b % 2 ? 1 : -1, x2 = seite * (-330 + 46 * t + (1 - an) * -820 + 16 * b); stil(el, "transform", `translateX(${x2.toFixed(1)}px)`);
        pillen[b].forEach((p, i) => { const px = (i - (JE - 1) / 2) * TAKT + x2, py = (b - MITTE) * HOCH; stil(p, "--an", welle < 0 ? "0" : klemm((welle - Math.hypot(px, py)) / 90).toFixed(2)); });
      });
      // Start, Pause, Ende fahren groß vorbei
      const w = (rz * Math.PI) / 180;
      AN.forEach((a, i) => {
        const rein = teil(t, a, a + 0.95), raus = teil(t, a + 1.7, a + 2.35, ein), weit = 980 * (1 - rein) - 1040 * raus - 26 * teil(t, a + 0.6, a + 1.9, gerade), ok = teil(t, a + 0.85, a + 1.3, feder);
        setz(e[`f${i}`], { x: weit * Math.cos(w), y: my + weit * Math.sin(w), z: 60, rz, s: (hoch ? 0.86 : 1.16) * (1 + 0.05 * Math.sin(klemm((t - a - 0.85) / 0.5) * Math.PI)), o: t > a && t < a + 2.4 ? 1 : 0 });
        stil(fok[i][0], "transform", `scale(${ok.toFixed(3)})`); text(fok[i][1], wirr(HASH[i], Math.floor(6 * teil(t, a + 0.7, a + 1.3, gerade)), t));
      });
      // Daraus die Arbeitszeit
      const z = teil(t, 5.9, 6.6), zw = teil(t, 7.5, 7.9, ein);
      setz(e.zeit, { y: y0 + 10 + (1 - z) * 110 - zw * 110, s: passt(e.zeit, Z.b) * (0.95 + 0.05 * z + 0.03 * teil(t, 6.6, 7.9, gerade)), o: teil(t, 5.9, 6.2) * (1 - teil(t, 7.6, 7.9)), b: (1 - z) * 14 + zw * 14 }); setz(e.zt, { y: y0 - (hoch ? 84 : 108) - zw * 60, s: 1.1, o: da(t, 6.2, 6.6, 7.4, 7.7) });
      // Das Schloss schnappt zu, die Welle läuft über das ganze Feld
      const c = teil(t, 7.85, 8.6, feder), zu = teil(t, 8.75, 9.05, ein), ruck = Math.sin(klemm((t - 9.02) / 0.32) * Math.PI), sw = teil(t, 10.85, 11.25, ein), sy = y0 - 22;
      setz(e.schloss, { y: sy + 9 * ruck, z: 40, s: (hoch ? 1.12 : 1.3) * (0.3 + 0.7 * c) * (1 - 0.05 * ruck) + 0.5 * sw, rz: (1 - c) * -24, o: teil(t, 7.85, 8.1) * (1 - teil(t, 10.95, 11.25)), b: sw * 16 });
      buegel.setAttribute("transform", `translate(0 ${(-13 * (1 - zu)).toFixed(2)})`);
      setz(e.stoss, { y: sy + 20, s: 0.4 + 5.2 * teil(t, 9.05, 10.5, gerade), o: t > 9.05 ? 0.9 * (1 - teil(t, 9.7, 10.5, gerade)) : 0 });
      const ab = hoch ? 150 : 172; text(hash, wirr(HASH.slice(0, 3).join(" "), Math.floor(20 * bahn(t, [[9.0, 0], [9.9, 1, gerade]])), t)); setz(e.hash, { y: sy + ab, o: da(t, 8.3, 8.7, 10.8, 11.1) }); setz(e.titel, { y: sy - ab + 8, s: 1.1, o: da(t, 8.3, 8.7, 9.0, 9.25) });
      const wo = (el: HTMLElement, a: number, c2: number) => { const i = teil(t, a, a + 0.6), o = teil(t, c2, c2 + 0.4, ein); setz(el, { y: y0 + (1 - i) * 90 - o * 90, o: teil(t, a, a + 0.3) * (1 - teil(t, c2 + 0.1, c2 + 0.4)), b: (1 - i) * 14 + o * 14, s: passt(el, Z.b) * (0.96 + 0.06 * teil(t, a, c2, gerade)) }); };
      wo(e.w1, 11.2, 12.5); wo(e.w2, 12.75, 14.35);
    },
  };
};
