import { KORN } from "@/lib/korn";
import { bahn, ein, feder, gerade, klemm, passt, setz, teil, weich } from "./takt";
import { bau, kopf, schirm, telefon, wort, zeichen, type Bau } from "./teile";
import s from "./spots.module.css";

/** Ein Wort nach dem anderen, groß in der Mitte. */
export const worte = (el: HTMLElement, t: number, a: number, c: number, y: number, platz = 840) => { const i = teil(t, a, a + 0.55), o = teil(t, c, c + 0.36, ein); setz(el, { y: y + (1 - i) * 96 - o * 96, o: teil(t, a, a + 0.28) * (1 - teil(t, c + 0.08, c + 0.36)), b: (1 - i) * 14 + o * 14, s: passt(el, platz) * (0.96 + 0.06 * teil(t, a, c, gerade)) }); };

/** Wechsel: Dateien fliegen in die App, heraus kommt der fertige Betrieb. */
export const wechsel: Bau = ({ kern, x, hoch }) => {
  kern.style.transform = `scale(${hoch ? 1 : 1.03})`; // wieder über den ganzen Streifen (Stefan, 02.01.2027)
  const y0 = hoch ? -64 : -44, W = hoch ? 112 : 158, D: [string, string, number, number, number][] = [["XLSX", "#1f7af0", -400, -178, -14], ["PDF", "#1f7af0", 404, -206, 12], ["JPG", "#1f7af0", -258, 150, 9], ["CSV", "#1f7af0", 304, 128, -10], ["DOCX", "#1f7af0", -40, -250, 4], ["PNG", "#1f7af0", 36, 232, -6]];
  const K = [["raum-buero", -338, -186], ["raum-kita", 0, -208], ["raum-empfang", 338, -186], ["raum-praxis", -338, 62]] as const, L = [["Lena", -66, 22], ["Marco", 82, 22], ["Petra", 230, 22], ["Kerstin", 378, 22]] as const;
  const e = bau(kern, {
    ...Object.fromEntries(D.map(([n, f], i) => [`d${i}`, `<div class="${s.datei}" style="--d:${f}"><em>${n}</em></div>`])),
    app: zeichen, stoss: `<div class="${s.ring}" style="background:none;box-shadow:inset 0 0 0 5px rgb(255 255 255 / .95)"></div>`,
    ...Object.fromEntries(K.map(([n], i) => [`k${i}`, `<div class="${s.kachel}" style="background-image:url(/media/neu/app/${n}.webp?v=6)"></div>`])), ...Object.fromEntries(L.map(([n], i) => [`l${i}`, `<div style="border-radius:50%;box-shadow:0 0 0 6px #fff,0 30px 50px -20px rgb(30 70 190 / .55)">${kopf(n, 104)}</div>`])),
    fenster: `<div class="${s.fenster}"><img src="/media/neu/app/voll-fenster.webp?v=1" alt=""></div>`, tel: telefon(["voll-heute"]), w1: wort(x.team, W), w2: wort(x.objekte, W), w3: wort(x.plan, W), w4: wort(x.da, W),
  } as Record<string, string>);
  return {
    farben: KORN.rosa,
    setzen(t) {
      const m = hoch ? 0.66 : 1;
      D.forEach(([, , dx, dy, rz], i) => {
        const a = teil(t, 0.05 + i * 0.09, 1.1 + i * 0.09, feder), g = teil(t, 2.5 + i * 0.27, 3.25 + i * 0.27, ein), w = g * 2.2, X = dx * m * (0.5 + 0.5 * a), Y = dy * (hoch ? 1.15 : 1) * (0.5 + 0.5 * a) + 12 * Math.sin(t * 1.5 + i * 1.3);
        setz(e[`d${i}`], { x: (X * Math.cos(w) - Y * Math.sin(w)) * (1 - g), y: y0 + (X * Math.sin(w) + Y * Math.cos(w)) * (1 - g), z: 120 * Math.sin(i * 1.9) * (1 - g), rx: 10 * Math.sin(t * 0.9 + i), ry: 22 * Math.sin(t * 0.8 + i * 2) + 160 * g, rz: rz + g * 90, s: (hoch ? 1.05 : 1.34) * a * (1 - 0.86 * g), o: a > 0.02 && g < 1 ? 1 : 0 });
      });
      const puls = D.reduce((v, _, i) => v + 0.09 * Math.sin(klemm((t - 3.22 - i * 0.27) / 0.26) * Math.PI), 0), a = teil(t, 1.7, 2.4, feder), platz = teil(t, 5.0, 5.45, ein);
      setz(e.app, { y: y0, s: a * (1 + puls) * (hoch ? 1 : 1.2) + 0.5 * platz, ry: (1 - a) * 140, o: t > 1.7 ? 1 - teil(t, 5.12, 5.42) : 0, b: platz * 14 }); setz(e.stoss, { y: y0, s: 0.5 + 4 * teil(t, 5.05, 6.0), o: t > 5.05 ? 1 - teil(t, 5.1, 5.9) : 0 });
      const zu = teil(t, 7.05, 7.75, weich), auf = (i: number) => teil(t, 5.1 + i * 0.06, 6.0 + i * 0.06, feder);
      K.forEach(([, dx, dy], i) => { const f = auf(i), dX = hoch ? [-150, 150, -150, 150][i] : dx, dY = hoch ? [-190, -190, -10, -10][i] : dy; setz(e[`k${i}`], { x: dX * f * (1 - zu), y: y0 + (hoch ? 20 : 46) + dY * f * (1 - zu), z: 60 * Math.sin(i * 2.2), ry: 14 * Math.sin(t + i) * (1 - zu), rz: (1 - f) * 40, s: f * (1 - 0.4 * zu) * (hoch ? 1.3 : 1.52), o: t > 5.1 ? 1 - teil(t, 7.4, 7.75) : 0 }); });
      L.forEach(([, dx, dy], i) => { const f = auf(i + 3), dX = hoch ? -198 + i * 132 : dx, dY = hoch ? 158 : dy + 68; setz(e[`l${i}`], { x: dX * f * (1 - zu), y: y0 + dY * f * (1 - zu), z: 90, s: f * (1 - 0.4 * zu) * (hoch ? 1.08 : 1.28), o: t > 5.25 ? 1 - teil(t, 7.4, 7.75) : 0 }); });
      const f = teil(t, 7.25, 8.35), d = teil(t, 7.25, 11.2, gerade), weg = teil(t, 10.6, 11.2, ein);
      setz(e.fenster, { x: hoch ? 60 : -40, y: y0 + (hoch ? 10 : 46) + (1 - f) * 200 + weg * 90, rx: 18 - 10 * d, ry: -30 + 34 * d, rz: 5 - 6 * d, s: (hoch ? 0.94 : 1.2) * (0.6 + 0.4 * f) + 0.16 * weg, o: teil(t, 7.25, 7.6) * (1 - teil(t, 10.75, 11.15)), b: weg * 12 });
      const h = teil(t, 8.15, 9.0, feder); setz(e.tel, { x: hoch ? 150 : 330, y: y0 + (hoch ? 90 : 96) + (1 - h) * 420 + weg * 160, z: 190, rx: 12 - 6 * d, ry: -34 + 26 * d, rz: 7 - 5 * d, s: hoch ? 0.68 : 0.88, o: t > 8.1 ? 1 - teil(t, 10.75, 11.1) : 0 }); schirm(e.tel, 0, bahn(t, [[8.1, 0], [11, 1, gerade]]));
      worte(e.w1, t, 11.05, 11.7, y0, hoch ? 536 : 840); worte(e.w2, t, 11.9, 12.55, y0, hoch ? 536 : 840); worte(e.w3, t, 12.75, 13.35, y0, hoch ? 536 : 840); worte(e.w4, t, 13.5, 14.5, y0, hoch ? 536 : 840);
    },
  };
};

