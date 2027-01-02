import { KORN } from "@/lib/korn";
import { aus, bahn, da, ein, feder, gerade, setz, stil, teil, text, weich } from "./takt";
import { bau, haken, klein, kopf, roh, rolle, wort, zone, type Bau } from "./teile";
import s from "./spots.module.css";

/** Ein Monat in Stunden je Tag, zusammen 142,5. */
const TAGE = [7, 8, 8.5, 8, 7.5, 0, 0, 8, 7, 8, 6, 7.5, 0, 0, 8, 8, 7, 6.5, 8, 0, 0, 7, 8, 7.5, 0, 0, 0, 7, 0, 0, 0], BIS = TAGE.map((_, i) => TAGE.slice(0, i + 1).reduce((a, b) => a + b, 0));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * Lohn als Spot (Stefan, 02.01.2027: „langweilig", Stundenlohn 22,30 €): Der Monat wächst Tag für Tag, die Stunden zählen mit. Stunden mal Stundenlohn, daraus rollt der Lohnwert.
 * Am Ende liegt der Stundenzettel als Karte da, ein Tipp auf „Freigeben", fertig. 142,5 h × 22,30 € = 3.177,75 €.
 */
export const lohn: Bau = ({ kern, x, lang, hoch }) => {
  const Z = zone(hoch), y0 = Z.y0, G = hoch ? 112 : 132, GS = hoch ? 86 : 128, en = lang === "en", k = en ? "." : ",", tsd = en ? "," : lang === "de" ? "." : " ", nach = en ? "" : " €", vor = en ? "€" : "";
  const STD = `142${k}5 h`, SATZ = `${vor}22${k}30${nach}`, WERT = `${vor}3${tsd}177${k}75${nach}`, num = (v: string) => v.replace(/\d/g, "#");
  const e = bau(kern, {
    kopf: `<div class="${s.marke}" style="padding-left:8px;box-shadow:0 26px 44px -22px rgb(40 30 120 / .45)">${kopf("Lena", 42)}<b>Lena Beispiel</b><span style="font-weight:480;color:#7c7e88">${roh(x.zettel)}</span></div>`,
    std: `<span class="${s.zahl}" style="font-size:${G}px;color:var(--schrift)"></span>`, tage: `<div class="${s.tage}" style="--tw:${hoch ? 11 : 14}px;--tg:${hoch ? 5 : 6}px">${TAGE.map((h) => (h ? `<i data-s style="height:${h * 17}px"></i>` : `<i data-s data-frei></i>`)).join("")}</div>`,
    l3: klein(x.std.replace(/^./, (c) => c.toUpperCase())), mal: wort("×", hoch ? 70 : 84, "var(--schrift2)"), satz: `<span class="${s.zahl}" style="font-size:${G * 0.62}px;color:var(--schrift)"></span>`, l1: klein(x.lohn), l2: klein(x.vertrag),
    summe: `<span class="${s.zahl}" style="font-size:${GS}px;color:var(--schrift)"></span>`, l4: `<div class="${s.marke}" style="height:48px;padding:0 20px;background:#1f7af0;color:#fff;box-shadow:0 20px 34px -16px rgb(20 60 180 / .7)"><b>${roh(x.wert)}</b></div>`,
    karte: `<div class="${s.zettelkarte}"><header>${kopf("Lena", 58)}<span><b>Lena Beispiel</b><small>${roh(x.zettel)}</small></span></header><div><p data-r><span>${roh(x.std)}</span><b>${STD}</b></p><p data-r><span>${roh(x.lohn)}</span><b>${SATZ}</b></p><p data-r data-sum><span>${roh(x.wert)}</span><b>${WERT}</b></p></div><div data-k>${haken(28)}<em data-kt style="font-style:normal"></em></div></div>`,
    tipp: `<div class="${s.tipp}" style="background:rgb(255 255 255 / .5);box-shadow:0 0 0 2.5px rgb(255 255 255 / .9),0 10px 30px -8px rgb(10 40 120 / .6)"></div>`, welle: `<div class="${s.kreis}" style="width:200px;height:200px;box-shadow:inset 0 0 0 5px #1f7af0"></div>`,
  });
  const Zf = (n: "std" | "satz" | "summe") => e[n].firstElementChild as HTMLElement, st = [...e.tage.querySelectorAll<HTMLElement>("[data-s]")], r = [...e.karte.querySelectorAll<HTMLElement>("[data-r]")], knopf = e.karte.querySelector<HTMLElement>("[data-k]")!, kt = e.karte.querySelector<HTMLElement>("[data-kt]")!;
  return {
    farben: KORN.rosa,
    setzen(t) {
      // 1 · Der Monat wächst, die Stunden zählen mit
      const a = teil(t, 0.1, 1.0), lauf = teil(t, 0.6, 2.9, gerade) * 31, voll = Math.min(30, Math.floor(lauf)), h = (voll ? BIS[voll - 1] : 0) + TAGE[voll] * (lauf - voll), eng = teil(t, 3.2, 4.1, weich), eins = teil(t, 5.7, 6.35, ein);
      rolle(Zf("std"), Math.min(1425, h * 10), num(STD));
      stil(Zf("std").firstElementChild as HTMLElement, "opacity", teil(h, 96, 100).toFixed(2)); // keine führende Null
      const lx = hoch ? 0 : -210, ly = hoch ? y0 - 112 : y0 - 6;
      setz(e.std, { x: mix(0, lx, eng) * (1 - eins), y: mix(y0 - 74 + (1 - a) * 90, ly, eng) + (y0 - ly) * eins, s: mix(1, 0.62, eng) * (1 - 0.3 * eins), o: teil(t, 0.1, 0.5) * (1 - teil(t, 6.0, 6.35)), b: (1 - a) * 12 + eins * 14 });
      setz(e.kopf, { y: Z.oben + 34 - (1 - a) * 30, s: hoch ? 0.86 : 0.8, o: teil(t, 0.3, 0.7) * (1 - teil(t, 3.1, 3.5)) });
      setz(e.tage, { y: y0 + 82 + eng * 40, s: hoch ? 1 : 1, o: teil(t, 0.4, 0.7) * (1 - teil(t, 3.1, 3.7)), b: eng * 8 });
      st.forEach((el, i) => stil(el, "transform", `scaleY(${teil(lauf, i - 0.4, i + 1.6, feder).toFixed(3)})`));
      // 2 · mal Stundenlohn
      const m = teil(t, 3.9, 4.5, feder), b = teil(t, 4.0, 4.8), rx = hoch ? 0 : 210, ry = hoch ? y0 + 92 : y0 - 6;
      setz(e.l3, { x: lx, y: ly + G * 0.36 + 14, o: da(t, 3.9, 4.3, 5.6, 5.9) });
      setz(e.mal, { y: hoch ? y0 - 6 : y0 - 10, s: m * (1 - eins), rz: (1 - m) * 90, o: t > 3.9 ? 1 - teil(t, 5.8, 6.1) : 0 });
      rolle(Zf("satz"), 2230 * teil(t, 4.2, 5.4, aus), num(SATZ));
      setz(e.satz, { x: rx * (1 - eins) + (1 - b) * 110, y: ry + (y0 - ry) * eins, s: 1 - 0.3 * eins, o: teil(t, 4.0, 4.4) * (1 - teil(t, 6.0, 6.35)), b: (1 - b) * 12 + eins * 14 });
      setz(e.l1, { x: rx, y: ry + G * 0.36 + 14, o: da(t, 4.5, 4.9, 5.6, 5.9) }); setz(e.l2, { x: rx, y: ry - G * 0.36 - 16, s: 0.84, o: hoch ? 0 : 0.8 * da(t, 4.9, 5.3, 5.6, 5.9) });
      // 3 · der Lohnwert
      const u = teil(t, 6.2, 6.9), uw = teil(t, 9.1, 9.6, ein);
      rolle(Zf("summe"), 317775 * teil(t, 6.3, 8.3, aus), num(WERT));
      setz(e.summe, { y: y0 + 6 - uw * 130, s: (1.3 - 0.3 * u) * (1 + 0.04 * teil(t, 6.9, 9.1, gerade)), o: teil(t, 6.2, 6.5) * (1 - teil(t, 9.2, 9.6)), b: (1 - u) * 18 + uw * 14 });
      const c = teil(t, 6.7, 7.3, feder); setz(e.l4, { y: y0 - GS * 0.5 - 44 - uw * 130, s: c, rz: (1 - c) * -12, o: t > 6.7 ? 1 - teil(t, 9.2, 9.5) : 0 });
      // 4 · Stundenzettel, ein Tipp, freigegeben
      const kk = teil(t, 9.35, 10.35, feder), d = teil(t, 9.35, 14.4, gerade), raus = teil(t, 14.2, 14.8, ein), frei = t > 11.42 && t < 15, KS = hoch ? 0.98 : 1.04, ky = y0 + (hoch ? 0 : 4);
      setz(e.karte, { y: ky + (1 - teil(t, 9.35, 10.1)) * 240 + raus * 520, rx: 10 - 6 * d, ry: (1 - kk) * 50 - 9 + 14 * d, rz: 2 - 3 * d, s: KS * bahn(t, [[11.3, 1], [11.42, 0.975], [11.75, 1, feder]]), o: teil(t, 9.35, 9.7) });
      r.forEach((el, i) => { const w = teil(t, 9.9 + i * 0.18, 10.5 + i * 0.18); stil(el, "opacity", w.toFixed(3)); stil(el, "transform", `translateX(${((1 - w) * 30).toFixed(1)}px)`); });
      if (knopf.hasAttribute("data-ok") !== frei) knopf.toggleAttribute("data-ok", frei); text(kt, frei ? x.frei : x.freigeben);
      const ty = ky + 139 * KS; setz(e.tipp, { x: 30, y: ty + (1 - teil(t, 10.8, 11.2)) * 110, z: 120, s: bahn(t, [[10.8, 1], [11.28, 1], [11.42, 0.72], [11.66, 1]]), o: da(t, 10.8, 11.1, 11.6, 11.85) });
      setz(e.welle, { x: 30, y: ty, z: 110, s: 0.2 + 2.4 * teil(t, 11.42, 12.1), o: t > 11.42 ? 0.8 * (1 - teil(t, 11.46, 12.1)) : 0 });
    },
  };
};
