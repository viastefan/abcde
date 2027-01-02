import { KORN } from "@/lib/korn";
import { bahn, ein, feder, gerade, klemm, setz, stil, teil, text, weich } from "./takt";
import { S, bau, haken, kopf, roh, satz, steigt, zone, type Bau } from "./teile";
import s from "./spots.module.css";

const NELLO = `<div class="${s.nello}"><img src="/media/nello/hand.webp" alt="" data-hand style="left:74.78%;top:31.64%;width:23.79%;transform-origin:24% 82%"><img src="/media/nello/koerper.webp" alt="" style="left:0;top:0;width:100%"><img src="/media/nello/arm.webp" alt="" data-arm style="left:82.49%;top:58.27%;width:16.74%"><img src="/media/nello/auge-l.webp" alt="" data-auge style="left:30.95%;top:25.82%;width:7.49%"><img src="/media/nello/auge-r.webp" alt="" data-auge style="left:45.7%;top:25.73%;width:7.71%"></div>`;
const LEUTE = ["Marco", "Anna", "Kerstin", "Petra", "Lena"] as const;
/** Der Plan läuft von Rand zu Rand: Zeit, Objekt, Person, Platz über oder unter der Mitte. Der erste Eintrag ist der neue. */
const PLAN = [["06:00", "Praxis Dr. Sommer", "Lena", -0.5], ["05:30", "Kita Sonnenhof", "Anna", -1.5], ["08:00", "Büro am Stadtpark", "Marco", 0.5], ["14:00", "Kita Sonnenhof", "Kerstin", 1.5], ["16:30", "Praxis Dr. Sommer", "Petra", 2.5]] as const;
/** Wo die Köpfe schweben, solange die Frage getippt wird: groß und unscharf am Rand des Feldes, zum Teil angeschnitten. */
const WEIT = [[-430, -150], [440, -196], [-372, 176], [446, 150], [90, -318]], GROSS = [1.7, 1.45, 1.3, 1.75, 1.35];
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * Nello als Spot (Stefan, 02.01.2027: „wie ein richtiger Marketing-Spot"): Die Frage tippt sich, das ganze Team tritt aus der Unschärfe in eine Reihe, ein Ring prüft einen nach dem anderen,
 * Lena bleibt übrig und rückt groß ins Bild, ihr Einsatz springt in den Plan, „Erledigt", am Ende winkt Nello. Am Handy steht die Frage groß auf dem Grund, weil ein Eingabefeld dort zu klein wäre.
 */
export const nello: Bau = ({ kern, x, hoch }) => {
  const Z = zone(hoch), y0 = Z.y0, D = hoch ? 106 : 150, K = hoch ? 0.86 : 1, yr = y0 + (hoch ? 34 : 12), W = hoch ? 540 : 640, PG = hoch ? 1.08 : 1.34, PD = 96 * PG, PRZ = -6, PW = (PRZ * Math.PI) / 180, GR = hoch ? 1.72 : 1.8, LX = hoch ? 0 : -228, LY = hoch ? y0 - 94 : y0 - 4;
  const grund = [x.nein1, x.nein2, x.nein1, x.nein2, x.ja];
  const e = bau(kern, {
    ...Object.fromEntries(LEUTE.map((n, i) => [`k${i}`, `<div class="${s.person}" style="--pf:${hoch ? 25 : 21}px">${kopf(n, 104)}<b>${n}</b></div>`])),
    frage: hoch ? `<div class="${s.sagt}" style="font-size:60px"><em data-tipp></em><u data-strich></u><em data-rest></em></div>`
      : `<div class="${s.eingabe}" style="width:650px;box-shadow:0 0 0 10px rgb(255 255 255 / .24),0 50px 90px -40px rgb(3 10 60 / .8)">${S}<path d="M12 5v14M5 12h14"/></svg><span><em data-tipp style="font-style:normal"></em><u data-strich></u></span><i data-los>${S}<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg></i></div>`,
    denkt: `<span class="${s.denkt}" style="font-size:${hoch ? 28 : 24}px;background-image:linear-gradient(90deg,rgb(255 255 255 / .55) 35%,#fff 50%,rgb(255 255 255 / .55) 65%)">${roh(x.schaut)}</span>`,
    ring: `<div class="${s.ring}" style="background:none;box-shadow:inset 0 0 0 5px #fff"></div>`, welle: `<div class="${s.ring}" style="background:none;box-shadow:inset 0 0 0 4px #fff"></div>`,
    grund: `<span class="${s.kleintext}" style="font-size:${hoch ? 30 : 26}px;color:#fff"></span>`, hk: haken(46).replace('style="', 'style="background:#fff;color:#1f7af0;box-shadow:0 10px 24px -8px rgb(3 14 80 / .7);'),
    w1: satz(x.lena, hoch ? 118 : 130), w2: satz(x.zeit, hoch ? 62 : 60, "rgb(255 255 255 / .88)"),
    ...Object.fromEntries(PLAN.map(([z, o, n], i) => [`p${i}`, `<div class="${s.planzeile}" style="--pb:${W}px"><time>${z}</time><span><strong>${o}</strong><small>${n}</small></span>${kopf(n, 58)}</div>`])),
    ok: `<div class="${s.marke}">${haken(36)}<b>${roh(x.erledigt)}</b></div>`, figur: NELLO,
  } as Record<string, string>);
  const q = (w: HTMLElement, k: string) => w.querySelector<HTMLElement>(k)!, tipp = q(e.frage, "[data-tipp]"), strich = q(e.frage, "[data-strich]"), rest = hoch ? q(e.frage, "[data-rest]") : null, los = hoch ? null : q(e.frage, "[data-los]");
  const namen = LEUTE.map((_, i) => q(e[`k${i}`], "b")), sagt = e.grund.firstElementChild as HTMLElement;
  const augen = [...e.figur.querySelectorAll<HTMLElement>("[data-auge]")], hand = q(e.figur, "[data-hand]"), arm = q(e.figur, "[data-arm]");
  return {
    farben: KORN.blau,
    setzen(t) {
      // 1 · Die Frage
      const n = Math.round(x.frage.length * teil(t, hoch ? 0.5 : 1.0, 3.0, gerade)), hochk = teil(t, 3.3, 4.15, weich), fort = teil(t, 6.35, 6.75, ein);
      text(tipp, x.frage.slice(0, n)); if (rest) text(rest, x.frage.slice(n)); stil(strich, "opacity", t > 3.3 ? "0" : t > 0.5 && t < 3.05 ? "1" : Math.floor(t * 2.4) % 2 ? "0" : "1");
      if (hoch) { const h = e.frage.offsetHeight, k = 1 - 0.46 * hochk; setz(e.frage, { x: -270 * (1 - k), y: mix(y0 - 10, Z.oben + 4 + (h * k) / 2, hochk), s: k, o: teil(t, 0.1, 0.5) * (1 - fort) }); }
      else {
        const an = teil(t, 0.15, 1.2); setz(e.frage, { y: mix(y0 + 4, Z.oben + 42, hochk) + (1 - an) * 130, z: 40, rx: (1 - an) * 38, s: mix(0.88, 0.66, hochk) * (0.86 + 0.14 * an) * (1 + 0.03 * teil(t, 1.2, 3.3, gerade)), o: teil(t, 0.15, 0.6) * (1 - fort), b: fort * 8 });
        stil(los!, "transform", `scale(${bahn(t, [[0, 0.7], [2.9, 0.7], [3.12, 1, feder], [3.26, 0.8], [3.6, 1, feder]]).toFixed(3)})`); stil(los!, "opacity", (0.35 + 0.65 * teil(t, 2.8, 3.1)).toFixed(2));
      }
      // 2 · Das Team tritt vor, ein Ring prüft einen nach dem anderen
      const wo = bahn(t, [[4.3, 0], [4.48, 0], [4.7, 1], [4.86, 1], [5.08, 2], [5.24, 2], [5.46, 3], [5.62, 3], [5.84, 4]]), nr = Math.round(wo), gross = teil(t, 6.6, 7.5, weich), flug = teil(t, 9.6, 10.45, weich);
      let lx = 0, ly = 0, ls = 1;
      LEUTE.forEach((_, i) => {
        const vor = hoch ? 0 : teil(t, 0.3 + i * 0.1, 1.5 + i * 0.1), k = teil(t, 3.4 + i * 0.06, 4.3 + i * 0.06, weich), matt = i < 4 ? teil(t, 4.42 + i * 0.385, 4.72 + i * 0.385, weich) : 0, raus = i < 4 ? teil(t, 6.55 + i * 0.05, 7.15 + i * 0.05, ein) : 0;
        let X = mix(WEIT[i][0] + 10 * Math.sin(t * 0.7 + i * 2), (i - 2) * D, k), Y = mix(WEIT[i][1] + 9 * Math.cos(t * 0.8 + i), yr, k) + (hoch ? (1 - k) * 260 : 0) + raus * 250, G = mix(GROSS[i], K, k) * (1 - 0.14 * matt), o = (hoch ? teil(t, 3.45 + i * 0.06, 3.9 + i * 0.06) : mix(0.78 * vor, 1, k)) * (1 - 0.55 * matt) * (1 - raus);
        if (i === 4) { X = mix(mix(X, LX, gross), ((W / 2 - 43) * Math.cos(PW) + 0.5 * 96 * Math.sin(PW)) * PG, flug); Y = mix(mix(Y, LY, gross), y0 + 6 + ((W / 2 - 43) * Math.sin(PW) - 0.5 * 96 * Math.cos(PW)) * PG, flug); G = mix(mix(G, GR * K, gross), (58 / 104) * PG, flug) * (1 + 0.1 * Math.sin(klemm((t - 5.95) / 0.45) * Math.PI)); o *= 1 - teil(t, 10.3, 10.48); lx = X; ly = Y; ls = G; }
        setz(e[`k${i}`], { x: X, y: Y, z: i === 4 ? 30 : 0, s: G, o, b: (hoch ? 0 : 5 * (1 - k)) + raus * 10 });
        stil(namen[i], "opacity", (teil(t, 4.0, 4.4) * (i === 4 ? 1 - teil(t, 6.5, 6.75) : 1)).toFixed(2));
      });
      setz(e.denkt, { y: yr - 52 * K - 52, o: hoch ? 0 : teil(t, 3.8, 4.2) * (1 - teil(t, 6.25, 6.55)) }); /* am Handy steht dort die Frage */ stil(e.denkt.firstElementChild as HTMLElement, "background-position", `${(100 - ((t * 60) % 100)).toFixed(1)}% 0`);
      setz(e.ring, { x: (wo - 2) * D, y: yr, s: ((104 * K + 30) / 300) * (1 + 0.05 * Math.sin(t * 9) * teil(t, 5.84, 6)), o: teil(t, 4.15, 4.4) * (1 - teil(t, 6.3, 6.55)) });
      text(sagt, `${LEUTE[nr]} · ${grund[nr]}`); setz(e.grund, { y: yr + 52 * K + (hoch ? 86 : 74), s: 1 + 0.06 * teil(t, 5.86, 6.2, feder) * (nr === 4 ? 1 : 0), o: teil(t, 4.42, 4.7) * (1 - teil(t, 6.3, 6.55)) * (nr === 4 ? 1 : 0.82) });
      const hkG = teil(t, 5.95, 6.5, feder) * (1 - teil(t, 9.55, 9.8)); setz(e.hk, { x: lx + 37 * ls, y: ly + 35 * ls, z: 40, s: hkG * Math.min(1.5, 0.5 + ls * 0.55), o: hkG > 0.01 ? 1 : 0 });
      const wl = teil(t, 5.95, 6.9); setz(e.welle, { x: 2 * D, y: yr, s: 0.4 + 3.2 * wl, o: t > 5.95 ? 0.7 * (1 - teil(t, 6.0, 6.85)) : 0 });
      // 3 · Lena, 6 bis 8 Uhr
      const geht = teil(t, 9.4, 9.8, ein); steigt(e.w1, t, 7.3); steigt(e.w2, t, 8.0);
      setz(e.w1, { x: hoch ? 0 : LX + 124 + e.w1.offsetWidth / 2, y: (hoch ? y0 + 44 : y0 - 36) - geht * 50, o: t > 7.25 ? 1 - geht : 0, b: geht * 12, s: 1 + 0.03 * teil(t, 7.3, 9.6, gerade) });
      setz(e.w2, { x: hoch ? 0 : LX + 128 + e.w2.offsetWidth / 2, y: (hoch ? y0 + 126 : y0 + 58) - geht * 50, o: t > 7.95 ? 1 - geht : 0, b: geht * 12 });
      // 4 · Der Einsatz steht im Plan
      const d = teil(t, 9.7, 12.2, gerade), weg = teil(t, 12.0, 12.45, ein);
      PLAN.forEach(([, , , wo], i) => {
        const quer = i % 2 ? -1 : 1, v = wo * PD, a = i ? teil(t, 9.55 + i * 0.1, 10.5 + i * 0.1) : teil(t, 10.15, 10.95, feder), o = i ? teil(t, 9.55 + i * 0.1, 9.8 + i * 0.1) : teil(t, 10.15, 10.4);
        setz(e[`p${i}`], { x: -v * Math.sin(PW) + (i ? quer * (1 - a) * 900 : (1 - a) * -60) - quer * 14 * d * (i ? 1 : 0), y: y0 + 6 + v * Math.cos(PW) + (i ? quer * (1 - a) * 900 * Math.sin(PW) : 0), z: i ? 0 : 20, rz: PRZ, s: PG * (i ? 1 : 1 + 0.05 * (1 - teil(t, 10.9, 11.5, weich))) * (1 + 0.16 * weg), o: o * (1 - weg), b: weg * 10 });
        if (!i) stil(e.p0.firstElementChild as HTMLElement, "box-shadow", `inset 0 0 0 ${(3 * teil(t, 10.4, 10.9)).toFixed(1)}px #1f7af0, 0 34px 56px -30px rgb(3 14 80 / .8)`);
      });
      const m = teil(t, 10.9, 11.5, feder); setz(e.ok, { x: hoch ? 120 : 190, y: y0 + 6 - PD * 1.06 - (hoch ? 12 : 20) - weg * 40, z: 90, rz: -6 + (1 - m) * -20, s: m * (1 + 0.1 * weg), o: t > 10.9 ? 1 - weg : 0 });
      // 5 · Nello winkt
      const auf = teil(t, 12.25, 13.25, feder), ab = teil(t, 14.2, 14.8, ein), wink = klemm((t - 12.9) / 0.4) * (1 - klemm((t - 14) / 0.3));
      setz(e.figur, { x: hoch ? 0 : 30, y: Z.y0 + 22 + (1 - auf) * 560 + ab * 560, rz: (1 - auf) * 9 + Math.sin(t * 2.4) * 1.4, s: hoch ? 0.6 : 0.66, o: t > 12.2 ? 1 : 0 }); // kleiner und ganz unter der Ausblendung (Stefan, 02.01.2027)
      stil(hand, "transform", `rotate(${(38 - 38 * wink + Math.sin(t * 13) * 13 * wink).toFixed(1)}deg) scale(${(0.3 + 0.7 * wink).toFixed(3)})`); stil(hand, "opacity", wink > 0.05 ? "1" : "0"); stil(arm, "opacity", wink > 0.05 ? "0" : "1");
      const zu = Math.abs((t % 1.9) - 1.5) < 0.06 ? 0.08 : 1; for (const a of augen) stil(a, "transform", `scaleY(${zu})`);
    },
  };
};
