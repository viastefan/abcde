import { KORN } from "@/lib/korn";
import { aus, bahn, da, ein, feder, gerade, klemm, setz, stil, teil, text, weich } from "./takt";
import { bau, haken, klein, kopf, roh, rolle, wort, zone, type Bau } from "./teile";
import s from "./spots.module.css";

/** Ein Monat in Stunden je Tag, zusammen 142,5. */
const TAGE = [7, 8, 8.5, 8, 7.5, 0, 0, 8, 7, 8, 6, 7.5, 0, 0, 8, 8, 7, 6.5, 8, 0, 0, 7, 8, 7.5, 0, 0, 0, 7, 0, 0, 0], BIS = TAGE.map((_, i) => TAGE.slice(0, i + 1).reduce((a, b) => a + b, 0));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * Lohn als Spot (Stefan, 02.01.2027: „anfangs wieder die große Zahl", Grafik über den ganzen Streifen): Der Stundenlohn rollt riesig herein. Dann wächst der Monat Tag für Tag als Balken von Rand zu Rand und zählt die Stunden mit,
 * daraus rollt der Lohnwert. Zum Schluss fährt der Blick nah über den Stundenzettel bis zur Taste, ein Tipp, freigegeben. 142,5 h × 22,30 € = 3.177,75 €.
 */
export const lohn: Bau = ({ kern, flaeche, x, lang, hoch }) => {
  const Z = zone(hoch), y0 = Z.y0, G = hoch ? 146 : 232, GS = hoch ? 100 : 166, en = lang === "en", k = en ? "." : ",", tsd = en ? "," : lang === "de" ? "." : " ", nach = en ? "" : " €", vor = en ? "€" : "";
  const STD = `142${k}5 h`, SATZ = `${vor}22${k}30${nach}`, WERT = `${vor}3${tsd}177${k}75${nach}`, num = (v: string) => v.replace(/\d/g, "#"), marke = (v: string) => `<div class="${s.marke}" style="height:52px;padding:0 24px;background:#1f7af0;color:#fff;box-shadow:0 20px 34px -16px rgb(20 60 180 / .7)"><b>${roh(v)}</b></div>`;
  const hinten = bau(flaeche, { monat: `<div class="${s.monat}">${TAGE.map((h) => `<i data-s${h ? "" : " data-frei"} style="height:${h ? 70 + h * 37 : 92}px"></i>`).join("")}</div>` });
  const e = bau(kern, {
    satz: `<span class="${s.zahl}" style="font-size:${G}px;color:var(--schrift)"></span>`, l1: marke(x.lohn), l2: klein(x.vertrag),
    std: `<span class="${s.zahl}" style="font-size:${G * (hoch ? 0.62 : 0.46)}px;color:var(--schrift)"></span>`, l3: klein(x.std.replace(/^./, (c) => c.toUpperCase())), mal: wort("×", hoch ? 66 : 84, "var(--schrift2)"),
    summe: `<span class="${s.zahl}" style="font-size:${GS}px;color:var(--schrift)"></span>`, l4: marke(x.wert),
    karte: `<div class="${s.zettelkarte}"><header>${kopf("Lena", 58)}<span><b>Lena Beispiel</b><small>${roh(x.zettel)}</small></span></header><div><p data-r><span>${roh(x.std)}</span><b>${STD}</b></p><p data-r><span>${roh(x.lohn)}</span><b>${SATZ}</b></p><p data-r data-sum><span>${roh(x.wert)}</span><b>${WERT}</b></p></div><div data-k>${haken(28)}<em data-kt style="font-style:normal"></em></div></div>`,
    tipp: `<div class="${s.tipp}" style="background:rgb(255 255 255 / .5);box-shadow:0 0 0 2.5px rgb(255 255 255 / .9),0 10px 30px -8px rgb(10 40 120 / .6)"></div>`, welle: `<div class="${s.kreis}" style="width:200px;height:200px;box-shadow:inset 0 0 0 5px #1f7af0"></div>`,
  });
  const Zf = (n: "std" | "satz" | "summe") => e[n].firstElementChild as HTMLElement, st = [...hinten.monat.querySelectorAll<HTMLElement>("[data-s]")], r = [...e.karte.querySelectorAll<HTMLElement>("[data-r]")], knopf = e.karte.querySelector<HTMLElement>("[data-k]")!, kt = e.karte.querySelector<HTMLElement>("[data-kt]")!;
  return {
    farben: KORN.rosa,
    setzen(t) {
      // 1 · Der Stundenlohn, riesig
      const a = teil(t, 0.05, 1.0), eng = teil(t, 2.9, 3.8, weich), eins = teil(t, 6.0, 6.6, ein), lx = hoch ? 0 : -228, ly = hoch ? y0 - 104 : y0 - 62, kl = hoch ? 0.62 : 0.46;
      rolle(Zf("satz"), 2230 * teil(t, 0.15, 2.0, aus), num(SATZ));
      setz(e.satz, { x: mix(0, lx, eng) * (1 - eins), y: mix(y0 + 4 + (1 - a) * 150, ly, eng) + (y0 - ly) * eins, rx: (1 - a) * -38, s: mix((0.9 + 0.1 * a) * (1 + 0.03 * teil(t, 1, 2.9, gerade)), kl, eng) * (1 - 0.3 * eins), o: teil(t, 0.05, 0.4) * (1 - teil(t, 6.25, 6.6)), b: (1 - a) * 14 + eins * 14 });
      const c1 = teil(t, 0.75, 1.35, feder); setz(e.l1, { x: lx * eng, y: mix(y0 - G * 0.5 - 50, ly - G * 0.25 - (hoch ? 58 : 46), eng), s: c1 * mix(1, 0.8, eng), rz: (1 - c1) * -12, o: t > 0.75 ? 1 - teil(t, 5.7, 6.0) : 0 });
      setz(e.l2, { y: y0 + G * 0.5 + 26, o: da(t, 1.5, 1.9, 2.7, 3.0) });
      // 2 · Der Monat wächst von Rand zu Rand, die Stunden zählen mit
      const lauf = teil(t, 3.3, 5.7, gerade) * 31, voll = Math.min(30, Math.floor(lauf)), h = (voll ? BIS[voll - 1] : 0) + TAGE[voll] * (lauf - voll), b = teil(t, 3.3, 4.0), rx = hoch ? 0 : 228, ry = hoch ? y0 + 62 : y0 - 62;
      const unter = teil(t, 6.1, 6.9, weich), tief = teil(t, 8.7, 9.5, ein), hk = hoch ? 0.78 : 1; // am Handy niedriger, damit die Stunden frei darüber stehen
      setz(hinten.monat, { y: (hoch ? 384 : 360) + 20 - 200 * hk + tief * 420, s: hk, sx: hoch ? 1.15 : 1, o: teil(t, 0.2, 0.9) * (1 - 0.3 * unter) * (1 - teil(t, 9.3, 9.5)) });
      st.forEach((el, i) => { const ruhe = 0.2 + 0.07 * Math.sin(t * 1.7 + i * 0.55), da2 = teil(lauf, i - 0.5, i + 1.8, feder), puls = 0.16 * Math.max(0, Math.sin(klemm((t - 6.7 - i * 0.045) / 0.7) * Math.PI)); stil(el, "transform", `scaleY(${(ruhe * teil(t, 0.2 + i * 0.02, 1.1 + i * 0.02) * (1 - da2) + da2 * (1 - 0.52 * unter) + puls).toFixed(3)})`); stil(el, "opacity", (0.4 + 0.6 * da2).toFixed(2)); });
      const m = teil(t, 3.6, 4.2, feder); setz(e.mal, { y: hoch ? y0 - 22 : ly - 4, s: m * (1 - eins), rz: (1 - m) * 90, o: t > 3.6 ? 1 - teil(t, 6.0, 6.3) : 0 });
      rolle(Zf("std"), Math.min(1425, h * 10), num(STD)); stil(Zf("std").firstElementChild as HTMLElement, "opacity", teil(h, 99, 100).toFixed(2)); // keine führende Null
      setz(e.std, { x: rx * (1 - eins) + (1 - b) * 130, y: ry + (y0 - ry) * eins, s: 1 - 0.3 * eins, o: teil(t, 3.3, 3.7) * (1 - teil(t, 6.25, 6.6)), b: (1 - b) * 12 + eins * 14 }); setz(e.l3, { x: rx, y: ry - G * 0.25 - (hoch ? 30 : 42), o: hoch ? 0 : da(t, 3.7, 4.1, 5.7, 6.0) });
      // 3 · Der Lohnwert
      const u = teil(t, 6.45, 7.1), uw = teil(t, 8.95, 9.4, ein);
      rolle(Zf("summe"), 317775 * teil(t, 6.5, 8.3, aus), num(WERT));
      setz(e.summe, { y: y0 - 6 - uw * 160, s: (1.35 - 0.35 * u) * (1 + 0.04 * teil(t, 7.1, 9, gerade)), o: teil(t, 6.45, 6.75) * (1 - teil(t, 9.05, 9.4)), b: (1 - u) * 18 + uw * 14 });
      const c = teil(t, 6.95, 7.5, feder); setz(e.l4, { y: y0 - GS * 0.5 - 56 - uw * 160, s: c, rz: (1 - c) * -12, o: t > 6.95 ? 1 - teil(t, 9.05, 9.35) : 0 });
      // 4 · Nah über den Stundenzettel bis zur Taste, ein Tipp, freigegeben, dann zurück
      const N = hoch ? 1.42 : 2.1, E = hoch ? 1.14 : 1.26, zur = teil(t, 9.9, 11.2, weich), weg = teil(t, 12.0, 13.2, weich), raus = teil(t, 14.2, 14.8, ein), an = teil(t, 9.15, 10.3), frei = t > 11.5 && t < 15, d = teil(t, 9.15, 14.6, gerade);
      const g = mix(N, E, weg) * (1 + 0.04 * d) * bahn(t, [[11.38, 1], [11.5, 0.985], [11.85, 1, feder]]), KY = 139, oben = y0 + 96 * N * (hoch ? 0.8 : 1), taste = y0 - KY * N + 46, ky = mix(mix(oben, taste, zur), y0 - 6, weg);
      setz(e.karte, { x: mix(hoch ? 20 : 60, 0, zur), y: ky + (1 - an) * 620 + raus * 760, rx: mix(20, 5, zur), ry: mix(-16, 5, d), rz: mix(-5, 1.5, d), s: g, o: teil(t, 9.15, 9.35) });
      r.forEach((el, i) => { const w = teil(t, 9.6 + i * 0.2, 10.3 + i * 0.2); stil(el, "opacity", w.toFixed(3)); stil(el, "transform", `translateX(${((1 - w) * 34).toFixed(1)}px)`); });
      if (knopf.hasAttribute("data-ok") !== frei) knopf.toggleAttribute("data-ok", frei); text(kt, frei ? x.frei : x.freigeben);
      const ty = y0 + 46; setz(e.tipp, { x: 40, y: ty + (1 - teil(t, 10.9, 11.3)) * 130, z: 120, s: 1.3 * bahn(t, [[10.9, 1], [11.36, 1], [11.5, 0.72], [11.74, 1]]), o: da(t, 10.9, 11.2, 11.66, 11.9) });
      setz(e.welle, { x: 40, y: ty, z: 110, s: 0.2 + 5 * teil(t, 11.5, 12.4), o: t > 11.5 ? 0.8 * (1 - teil(t, 11.55, 12.35)) : 0 });
    },
  };
};
