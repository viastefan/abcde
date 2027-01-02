import { tief } from "@/lib/korn";
import { TEAM_MINDEST_EUR, TEAM_PREIS_EUR_PRO_PERSON, ULTRA_MINDEST_EUR, ULTRA_PREIS_EUR_PRO_PERSON, monatspreis } from "@/lib/tarif";
import { bahn, ein, feder, gerade, klemm, setz, stil, teil, text, weich } from "./takt";
import { worte } from "./b";
import { bau, klein, roh, rolle, wort, zone, type Bau } from "./teile";
import s from "./spots.module.css";

const PLUS = TEAM_PREIS_EUR_PRO_PERSON ?? 0, ULTRA = ULTRA_PREIS_EUR_PRO_PERSON ?? 0;

/**
 * Faire Preise als Spot (Stefan, 02.01.2027: wieder über den ganzen Streifen): Ein Regler von Rand zu Rand für die Zahl der Mitarbeiter, der Preis für Plus rechnet mit (aus lib/tarif.ts, netto, nie unter dem Mindestpreis).
 * Dann die drei Tarife als Karten und drei Sätze. Netto und Mindestpreis stehen immer dabei.
 */
export const preise: Bau = ({ kern, x, lang, hoch }) => {
  const Z = zone(hoch), y0 = Z.y0, G = hoch ? 178 : 250, BB = hoch ? 760 : 1180, nach = lang === "en" ? "" : " €", vor = lang === "en" ? "€" : "", K: [string, string, string, string][] = [["Free", "0", x.immer, "linear-gradient(160deg,#fff,#dde8fb);color:#17181b"], ["Plus", String(PLUS), x.ab.replace("{p}", String(TEAM_MINDEST_EUR)), "linear-gradient(160deg,#3f97ff,#1257d8)"], ["Ultra", String(ULTRA), x.ab.replace("{p}", String(ULTRA_MINDEST_EUR)), "linear-gradient(155deg,#2546c4,#0e1d6e 88%)"]];
  const e = bau(kern, {
    tarif: `<div class="${s.marke}" style="height:48px;padding:0 22px"><b>Plus</b></div>`, zahl: `<span class="${s.zahl}" style="font-size:${G}px;color:var(--schrift)"></span>`, u1: klein(x.netto, "rgb(255 255 255 / .86)"),
    regler: `<div class="${s.regler}" style="--bb:${BB}px"><i data-f></i><u data-k></u><b data-n></b></div>`,
    ...Object.fromEntries(K.map(([n, p, u, f], i) => [`k${i}`, `<div class="${s.preis}" style="background:${f}"><b>${n}</b><span><strong>${vor}${p}${nach}</strong><small>${roh(i ? x.je : u)}</small>${i ? `<small>${roh(u)}</small>` : ""}</span></div>`])), w1: wort(x.kuendbar, hoch ? 58 : 108), w2: wort(x.mit, hoch ? 84 : 150), w3: wort(x.einrichtung, hoch ? 72 : 138),
  } as Record<string, string>);
  const z = e.zahl.firstElementChild as HTMLElement, fuell = e.regler.querySelector<HTMLElement>("[data-f]")!, knopf = e.regler.querySelector<HTMLElement>("[data-k]")!, zahl = e.regler.querySelector<HTMLElement>("[data-n]")!;
  return {
    farben: tief(2.6, 3.1, 6.2, 2),
    setzen(t) {
      // 1 · Der Regler rechnet
      const a = teil(t, 0.1, 0.9), o = teil(t, 5.45, 6.0, ein), wo = bahn(t, [[0, 3], [1.3, 3], [2.4, 8, weich], [3.0, 8], [4.2, 15, weich]]), n = Math.round(wo);
      rolle(z, Math.abs(wo - n) < 0.001 ? monatspreis("team", n) : Math.max(TEAM_MINDEST_EUR, wo * PLUS), `${vor}###${nach}`); // an den Haltepunkten genau der Preis aus lib/tarif.ts, dazwischen rollen die Ziffern mit dem Regler
      setz(e.tarif, { y: Z.oben + (hoch ? 34 : 16) - (1 - a) * 30 - o * 40, s: (hoch ? 1 : 0.92) * teil(t, 0.3, 0.9, feder), o: t > 0.3 ? 1 - o : 0 });
      setz(e.zahl, { y: y0 - (hoch ? 58 : 50) + (1 - a) * 120 - o * 60, s: (0.88 + 0.12 * a) * (1 - 0.3 * o), rx: (1 - a) * -40, o: teil(t, 0.1, 0.45) * (1 - teil(t, 5.6, 6.0)), b: (1 - a) * 14 + o * 16 });
      setz(e.u1, { y: y0 - (hoch ? 58 : 50) + G * 0.5 + 16 - o * 50, o: teil(t, 0.7, 1.1) * (1 - teil(t, 5.5, 5.8)) });
      const r = teil(t, 0.5, 1.2); setz(e.regler, { y: Z.unten - (hoch ? 20 : 2) + (1 - r) * 60 - o * 30, o: teil(t, 0.5, 0.9) * (1 - teil(t, 5.5, 5.85)), b: o * 10 });
      const pr = `${(28 + ((wo - 3) / 12) * 44).toFixed(2)}%`; stil(fuell, "width", pr); stil(knopf, "left", pr); stil(zahl, "left", pr); text(zahl, `${n} ${x.leute}`);
      stil(knopf, "scale", (1 + 0.12 * Math.sin(klemm((t - 1.3) / 1.1) * Math.PI) + 0.12 * Math.sin(klemm((t - 3.0) / 1.2) * Math.PI)).toFixed(3));
      // 2 · Drei Tarife
      const zu = teil(t, 10.3, 10.95, ein), M = hoch ? 0.62 : 1;
      K.forEach((_, i) => { const f = teil(t, 5.75 + i * 0.16, 6.85 + i * 0.16), m = i - 1, d = teil(t, 5.8, 10.9, gerade), hebt = klemm(1 - Math.abs(t - 7.7 - i * 0.75) / 0.6); setz(e[`k${i}`], { x: m * (hoch ? 189 : 288) * f, y: y0 + 8 + (1 - f) * 520 + (hoch ? Math.abs(m) * 14 : 0) - 22 * weich(hebt) + zu * 600, z: hoch ? -Math.abs(m) * 90 + 60 * hebt : 50 * hebt, rx: (1 - f) * 50, ry: m * (hoch ? -10 : -16) * (1 - 0.5 * d) + (1 - f) * 60, rz: m * (hoch ? 4 : 3), s: M, o: t > 5.7 ? 1 : 0 }); if (hoch) stil(e[`k${i}`], "z-index", String(i === 1 ? 3 : 2 - Math.abs(m) + Math.round(hebt * 4))); });
      worte(e.w1, t, 10.85, 11.95, y0, Z.b); worte(e.w2, t, 12.15, 13.1, y0, Z.b); worte(e.w3, t, 13.3, 14.5, y0, Z.b);
    },
  };
};
