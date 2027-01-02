import { orbit } from "@/lib/korn";
import { bahn, da, ein, feder, gerade, klemm, setz, stil, teil, text, weich } from "./takt";
import { S, bau, haken, roh, rolle, schirm, telY, telefon, wort, zone, type Bau } from "./teile";
import s from "./spots.module.css";

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const MARKEN = [0, 0.433, 1]; // 06:02, 09:30, 14:02 auf dem Tag von 06:02 bis 14:02

/**
 * Schicht als Spot (Stefan, 02.01.2027: kleiner, das Telefon nie im Ausblendbereich oben, mehr Mühe): Die Taste „Schicht starten" löst sich aus dem Telefon und kommt groß nach vorn, ein Tipp,
 * sie wird blau und zählt, die Mitteilung und „Standort bestätigt" kommen dazu. Dann läuft der Tag im Zeitraffer: die Uhr von 06:02 bis 14:02, darunter füllt sich der Tag mit Start, Pause, Ende.
 */
export const schicht: Bau = ({ kern, x, hoch }) => {
  const Z = zone(hoch), y0 = Z.y0, S1 = hoch ? 1 : 1.16, PX = hoch ? 0 : 252, PY = telY(hoch, S1, hoch ? 0 : -18), RX = hoch ? 0 : -206, RY = hoch ? y0 + 56 : y0 + 2, RG = hoch ? 1.2 : 1, G = hoch ? 176 : 262, S2 = hoch ? 1.5 : 1.95;
  const e = bau(kern, {
    tel: telefon(["heute", "schicht"]),
    rufer: `<div class="${s.rufer}"><i>${S}<path data-a d="M8.5 5.5v13l10.500-6.500z" fill="currentColor" stroke="none"/><path data-b d="M8.500 6v12M15.500 6v12" stroke-width="3.4" style="display:none"/></svg></i><span><b data-t></b><small>Praxis Dr. Sommer · 06:00</small></span></div>`,
    welle: `<div class="${s.kreis}" style="width:200px;height:200px;box-shadow:inset 0 0 0 5px #1f7af0"></div>`, tipp: `<div class="${s.tipp}" style="background:rgb(31 122 240 / .3);box-shadow:0 0 0 2.5px rgb(31 122 240 / .7),0 10px 30px -8px rgb(10 40 120 / .5)"></div>`,
    push: `<div class="${s.push}"><img src="/icons/icon-192.png?v=101" alt=""><span><b>${roh(x.gestartet)}<time>06:02</time></b><small>Praxis Dr. Sommer</small></span></div>`, ok: `<div class="${s.marke}">${haken(36)}<b>${roh(x.bestaetigt)}</b></div>`,
    uhr: `<span class="${s.zahl}" style="font-size:${G}px;color:var(--schrift)"></span>`,
    tag: `<div class="${s.tagbalken}" style="--bb:${hoch ? 440 : 740}px"><i data-f></i>${([[x.start, "06:02"], [x.pause, "09:30"], [x.ende, "14:02"]] as const).map(([n, z], i) => `<span data-m style="left:${MARKEN[i] * 100}%"><b>${roh(n)}</b><time>${z}</time></span>`).join("")}</div>`,
    wort: wort(x.laeuft, hoch ? 128 : 200), balken: `<div style="display:flex;align-items:center;gap:11px;height:104px">${"<i data-b style='width:13px;height:100%;border-radius:8px;background:#1f7af0'></i>".repeat(5)}</div>`,
  });
  const zahl = e.uhr.firstElementChild as HTMLElement, b = [...e.balken.querySelectorAll<HTMLElement>("[data-b]")], rufer = e.rufer.firstElementChild as HTMLElement, q = (k: string) => e.rufer.querySelector<HTMLElement>(k)!, rt = q("[data-t]"), ra = q("[data-a]"), rb = q("[data-b]");
  const fuell = e.tag.querySelector<HTMLElement>("[data-f]")!, marken = [...e.tag.querySelectorAll<HTMLElement>("[data-m]")];
  return {
    farben: orbit(3.4, 1.9, 5.4, 1.9),
    setzen(t) {
      const an = teil(t, 0.1, 1.5), geht = teil(t, 6.0, 6.7, ein), wieder = teil(t, 11.5, 12.7), raus = teil(t, 14.2, 14.85, ein), d = teil(t, 0.1, 6.6, gerade), dreh = (hoch ? -12 : -24) + 12 * d, zwei = teil(t, 11.5, 14.6, gerade);
      if (t < 8) setz(e.tel, { x: PX + (1 - an) * 240, y: PY + (1 - an) * 520 + geht * 760, rx: 7 + (1 - an) * 24, ry: dreh - (1 - an) * 30, rz: (hoch ? 2 : 4) * (1 - d) + (1 - an) * 10, s: S1 });
      else setz(e.tel, { x: 0, y: mix(y0 + 326 * S2 - (hoch ? 250 : 330), y0 + (hoch ? 90 : 60), teil(t, 12.0, 14.4, weich)) + (1 - wieder) * 900 + raus * 900, rx: 18 - 10 * wieder, ry: -20 + 30 * zwei, rz: 7 - 10 * zwei, s: S2, o: t > 11.4 ? 1 : 0 });
      schirm(e.tel, t > 8 ? 1 : teil(t, 3.5, 4.1, weich), bahn(t, [[0, 0], [1.9, 1, gerade], [4, 0], [6.4, 1, gerade], [11.5, 0], [14.6, 1, gerade]]));
      // Die Taste löst sich aus dem Telefon
      const r = teil(t, 1.7, 2.7, weich), laeuft = t > 3.36 && t < 8, fort = teil(t, 6.0, 6.5, ein);
      setz(e.rufer, { x: mix(PX, RX, r), y: mix(PY - 215 * S1, RY, r), z: 50 + 70 * r, ry: dreh * (1 - r), s: mix(0.6 * S1, RG, r) * bahn(t, [[3.2, 1], [3.34, 0.93], [3.62, 1, feder]]), o: teil(t, 1.7, 1.9) * (1 - fort), b: fort * 10 });
      if (rufer.hasAttribute("data-an") !== laeuft) rufer.toggleAttribute("data-an", laeuft);
      text(rt, laeuft ? `00:00:0${Math.min(9, Math.floor(t - 3.36))}` : x.starten); stil(ra, "display", laeuft ? "none" : ""); stil(rb, "display", laeuft ? "" : "none");
      setz(e.tipp, { x: RX + 40, y: RY + 8 + (1 - teil(t, 2.75, 3.15)) * 110, z: 150, s: bahn(t, [[2.7, 1], [3.2, 1], [3.36, 0.72], [3.6, 1]]) * RG, o: da(t, 2.75, 3.05, 3.5, 3.75) });
      setz(e.welle, { x: RX + 40, y: RY + 8, z: 140, s: 0.2 + 2.1 * teil(t, 3.36, 4.0), o: t > 3.36 ? 0.8 * (1 - teil(t, 3.4, 4.0)) : 0 });
      const p = teil(t, 4.5, 5.3, feder); setz(e.push, { x: RX, y: (hoch ? Z.oben + 48 : RY - 118) - (1 - p) * 60, z: 130, s: (hoch ? 0.84 : 0.7) * (0.8 + 0.2 * p), rx: (1 - p) * -30, o: teil(t, 4.5, 4.75) * (1 - fort), b: fort * 8 });
      const c = teil(t, 5.1, 5.7, feder); setz(e.ok, { x: RX, y: RY + (hoch ? 98 : 96), z: 130, s: c, o: t > 5.1 ? 1 - fort : 0, b: fort * 8 });
      // Der Tag im Zeitraffer
      const u = teil(t, 6.6, 7.3), uw = teil(t, 9.8, 10.25, ein), lauf = teil(t, 7.25, 9.45, weich), m = 362 + 480 * lauf;
      rolle(zahl, Math.floor(m / 60) * 100 + (m % 60), "##:##");
      setz(e.uhr, { y: y0 - (hoch ? 50 : 62) + (1 - u) * 110 - uw * 100, rx: (1 - u) * -46, s: 0.9 + 0.1 * u, o: teil(t, 6.6, 6.95) * (1 - teil(t, 9.85, 10.25)), b: (1 - u) * 12 + uw * 14 });
      setz(e.tag, { y: y0 + (hoch ? 104 : 136) + (1 - teil(t, 6.85, 7.45)) * 70 - uw * 60, o: teil(t, 6.85, 7.2) * (1 - teil(t, 9.85, 10.2)), b: uw * 10 });
      stil(fuell, "transform", `scaleX(${lauf.toFixed(4)})`); marken.forEach((el, i) => stil(el, "--p", (feder(klemm((lauf - MARKEN[i] + 0.02) / 0.09)) * teil(t, 7.0, 7.3)).toFixed(3)));
      // Läuft.
      const l = teil(t, 10.15, 10.7), lw = teil(t, 11.35, 11.8, ein), nb = e.wort.offsetWidth / 2;
      setz(e.wort, { x: 52, y: y0 + (1 - l) * 90 - lw * 110, o: teil(t, 10.15, 10.45) * (1 - teil(t, 11.45, 11.8)), b: (1 - l) * 12 + lw * 14 });
      setz(e.balken, { x: 52 - nb - 68, y: y0 + 6 - lw * 110, s: (hoch ? 0.84 : 1.3) * teil(t, 10.3, 10.85, feder), o: t > 10.3 ? 1 - teil(t, 11.45, 11.8) : 0 });
      b.forEach((i, n) => stil(i, "transform", `scaleY(${(0.28 + 0.72 * Math.abs(Math.sin(t * 5.2 + n * 1.1))).toFixed(3)})`));
    },
  };
};
