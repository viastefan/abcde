import { TEAM_MINDEST_EUR, TEAM_PREIS_EUR_PRO_PERSON, ULTRA_MINDEST_EUR, ULTRA_PREIS_EUR_PRO_PERSON } from "@/lib/tarif";
import { aus, bahn, da, ein, feder, gerade, klemm, passt, setz, stil, teil, text, weich } from "./takt";
import { bau, haken, klein, kopf, roh, rolle, schirm, telefon, wort, zeichen, type Bau } from "./teile";
import s from "./spots.module.css";

/** Ein Wort nach dem anderen, groß in der Mitte. */
const worte = (el: HTMLElement, t: number, a: number, c: number, y: number, platz = 840) => { const i = teil(t, a, a + 0.55), o = teil(t, c, c + 0.36, ein); setz(el, { y: y + (1 - i) * 96 - o * 96, o: teil(t, a, a + 0.28) * (1 - teil(t, c + 0.08, c + 0.36)), b: (1 - i) * 14 + o * 14, s: passt(el, platz) * (0.96 + 0.06 * teil(t, a, c, gerade)) }); };

/** Standort: über die Karte zum Objekt, bestätigt; geprüft wird nur in einzelnen Momenten. */
export const standort: Bau = ({ kern, x, hoch }) => {
  const y0 = hoch ? -64 : -44, W = hoch ? 116 : 164;
  // Weg auf der Karte (1290 × 1050), endet in der Mitte am Pin
  const WEG = "M250 905 C 330 800, 300 700, 420 660 S 560 720, 640 640 S 610 520, 645 470";
  const e = bau(kern, {
    karte: `<div class="${s.karte3}"><svg viewBox="0 0 1290 1050" fill="none" style="position:absolute;inset:0;width:100%;height:100%"><path d="${WEG}" stroke="#fff" stroke-width="22" stroke-linecap="round" data-weg0 pathLength="1" stroke-dasharray="1"/><path d="${WEG}" stroke="#1f7af0" stroke-width="13" stroke-linecap="round" data-weg pathLength="1" stroke-dasharray="1"/></svg><div class="${s.punkt}" data-punkt style="position:absolute;left:-17px;top:-17px"></div><div class="${s.ring}" data-ring style="position:absolute;left:495px;top:320px"></div></div>`,
    stift: `<div class="${s.stift}"><i></i></div>`, push: `<div class="${s.push}" style="width:${hoch ? 540 : 590}px"><span data-ok style="flex:none">${haken(66)}</span><span><b>${roh(x.ort)}<time data-m></time></b><small data-satz></small></span></div>`,
    nebel: `<div style="width:2400px;height:2000px;background:linear-gradient(160deg,#0fb6b0,#0a86c9 60%,#0a4fa8)"></div>`, m1: wort(x.start, W), m2: wort(x.pause, W), m3: wort(x.ende, W), d1: wort(x.dazwischen, W * (hoch ? 0.72 : 0.58)), d2: wort(x.nichts, W * (hoch ? 0.72 : 0.58), "rgb(255 255 255 / .62)"),
    blitz: `<div class="${s.ring}" style="background:none;box-shadow:inset 0 0 0 4px #fff"></div>`,
  });
  const q = <T extends Element>(k: string) => e.karte.querySelector<T>(k)!, weg = q<SVGPathElement>("[data-weg]"), weg0 = q<SVGPathElement>("[data-weg0]"), punkt = q<HTMLElement>("[data-punkt]"), ring = q<HTMLElement>("[data-ring]"), ok = e.push.querySelector<HTMLElement>("[data-ok]")!, meter = e.push.querySelector<HTMLElement>("[data-m]")!, satz = e.push.querySelector<HTMLElement>("[data-satz]")!, lang = weg.getTotalLength() || 1;
  return {
    farben: { c: ["#0fb6b0", "#12c9b6", "#0a5fb4", "#9df0d4"], r: 0.7, k: 2.1, s: 1.9, korn: 0.6 },
    setzen(t) {
      const an = teil(t, 0, 1.6), p = teil(t, 0.7, 4.3, weich), nah = teil(t, 4.0, 5.6, weich), fort = teil(t, 8.2, 9.0, ein), zurueck = teil(t, 14.3, 15, weich);
      const P = weg.getPointAtLength(lang * p), Z = weg.getPointAtLength(lang); // die Kamera folgt dem Punkt
      const kx = 645 - (P.x * (1 - nah) + Z.x * nah), ky = 525 - (P.y * (1 - nah) + Z.y * nah), gr = (hoch ? 1.15 : 1.22) + 0.5 * nah + 0.12 * teil(t, 5.6, 8.2, gerade) + 0.9 * fort, rx = 56 - 40 * nah, rz = -26 + 22 * p + 4 * nah;
      const spitz = Math.cos((rx * Math.PI) / 180), dreh = (rz * Math.PI) / 180, X = (kx * Math.cos(dreh) - ky * Math.sin(dreh)) * gr, Y = (kx * Math.sin(dreh) + ky * Math.cos(dreh)) * gr;
      setz(e.karte, { x: X, y: y0 + 40 + Y * spitz + (1 - an) * 120, z: -(1 - an) * 500 - Y * Math.sin((rx * Math.PI) / 180) * -1, rx, rz, s: gr, o: t < 9.1 ? an : 0 });
      for (const w of [weg, weg0]) stil(w as unknown as HTMLElement, "stroke-dashoffset", (1 - p).toFixed(4));
      stil(punkt, "transform", `translate(${P.x.toFixed(1)}px,${P.y.toFixed(1)}px)`); const r = teil(t, 4.75, 5.6, feder); stil(ring, "transform", `scale(${(r * (0.86 + 0.06 * Math.sin(t * 4))).toFixed(3)})`); stil(ring, "opacity", r.toFixed(2));
      const st = teil(t, 4.25, 4.95, feder); setz(e.stift, { x: 0, y: y0 + 40 - 66 - (1 - st) * 420, z: 60, s: 1.1 + 0.2 * nah, o: t > 4.2 ? 1 - teil(t, 8.4, 8.8) : 0 });
      const c = teil(t, 1.0, 1.9, feder), da2 = t > 5.0; text(satz, da2 ? x.bestaetigt : x.weg); text(meter, `${Math.round(430 - 422 * p)} m`); stil(ok, "transform", `scale(${teil(t, 5.0, 5.55, feder).toFixed(3)})`); stil(ok, "margin-left", `${(-84 * (1 - teil(t, 4.95, 5.4))).toFixed(1)}px`);
      setz(e.push, { x: 0, y: y0 - (hoch ? 236 : 170) - (1 - c) * 110 - fort * 200, z: 120, s: (hoch ? 0.94 : 0.9) * (0.86 + 0.14 * c), rx: (1 - c) * -34, o: teil(t, 1.0, 1.3) * (1 - teil(t, 8.2, 8.5)) });
      setz(e.nebel, { o: teil(t, 8.45, 8.95, weich) * (1 - teil(t, 9.0, 9.05)) });
      // Drei Momente, dazwischen nichts
      worte(e.m1, t, 9.0, 9.75, y0, hoch ? 536 : 840); worte(e.m2, t, 10.0, 10.75, y0, hoch ? 536 : 840); worte(e.m3, t, 11.0, 11.75, y0, hoch ? 536 : 840);
      const b = [9.1, 10.1, 11.1].map((a) => (t >= a && t < a + 1 ? t - a : -1)).find((v) => v >= 0) ?? -1; setz(e.blitz, { y: y0, s: 0.5 + 3.4 * teil(b, 0, 0.95), o: b < 0 ? 0 : 0.7 * (1 - teil(b, 0.05, 0.9)) });
      const i = teil(t, 12.05, 12.7), j = teil(t, 12.6, 13.2), o = teil(t, 14.2, 14.7, ein), fg = hoch ? passt(e.d1, 536) : Math.min(1, 820 / Math.max(1, e.d1.offsetWidth + e.d2.offsetWidth)), breit = ((e.d1.offsetWidth + e.d2.offsetWidth) / 2) * fg + 6;
      setz(e.d1, { x: hoch ? 0 : -breit + (e.d1.offsetWidth * fg) / 2, s: fg, y: y0 - (hoch ? 54 : 0) + (1 - i) * 80, o: i * (1 - o), b: (1 - i) * 12 + o * 12 }); setz(e.d2, { x: hoch ? 0 : breit - (e.d2.offsetWidth * fg) / 2, s: fg, y: y0 + (hoch ? 54 : 0), o: j * (1 - o), b: (1 - j) * 20 + o * 12 });
      void zurueck; void klemm;
    },
  };
};

/** Wechsel: Dateien fliegen in die App, heraus kommt der fertige Betrieb. */
export const wechsel: Bau = ({ kern, x, hoch }) => {
  const y0 = hoch ? -64 : -44, W = hoch ? 112 : 158, D: [string, string, number, number, number][] = [["XLSX", "#16a765", -340, -120, -14], ["PDF", "#ef4136", 330, -160, 12], ["JPG", "#8a5cf6", -230, 130, 9], ["CSV", "#1f7af0", 250, 110, -10], ["DOCX", "#2b63d9", -20, -166, 4], ["PNG", "#f2790f", 40, 176, -6]];
  const K = [["raum-buero", -284, -150], ["raum-praxis", 0, -175], ["raum-empfang", 284, -150], ["raum-kita", -284, 60]] as const, L = [["Lena", 0, 30], ["Marco", 118, 30], ["Petra", 236, 30], ["Kerstin", 354, 30]] as const;
  const e = bau(kern, {
    ...Object.fromEntries(D.map(([n, f], i) => [`d${i}`, `<div class="${s.datei}" style="--d:${f}"><em>${n}</em></div>`])),
    app: zeichen, stoss: `<div class="${s.ring}" style="background:none;box-shadow:inset 0 0 0 5px rgb(255 255 255 / .9)"></div>`,
    ...Object.fromEntries(K.map(([n], i) => [`k${i}`, `<div class="${s.kachel}" style="background-image:url(/media/neu/app/${n}.webp?v=6)"></div>`])), ...Object.fromEntries(L.map(([n], i) => [`l${i}`, `<div style="border-radius:50%;box-shadow:0 0 0 6px #fff,0 30px 50px -20px rgb(80 10 60 / .7)">${kopf(n, 104)}</div>`])),
    fenster: `<div class="${s.fenster}"><img src="/media/neu/app/plan.webp?v=6" alt=""></div>`, tel: telefon(["plan"]), w1: wort(x.team, W), w2: wort(x.objekte, W), w3: wort(x.plan, W), w4: wort(x.da, W),
  } as Record<string, string>);
  return {
    farben: { c: ["#ff3f8e", "#ff5d4d", "#7a2ff5", "#ff9d52"], r: 2.1, k: 2.3, s: 5.1, korn: 0.64 },
    setzen(t) {
      const m = hoch ? 0.66 : 1;
      D.forEach(([, , dx, dy, rz], i) => {
        const a = teil(t, 0.05 + i * 0.09, 1.1 + i * 0.09, feder), g = teil(t, 2.5 + i * 0.27, 3.25 + i * 0.27, ein), w = g * 2.2, X = dx * m * (0.5 + 0.5 * a), Y = dy * (hoch ? 1.15 : 1) * (0.5 + 0.5 * a) + 12 * Math.sin(t * 1.5 + i * 1.3);
        setz(e[`d${i}`], { x: (X * Math.cos(w) - Y * Math.sin(w)) * (1 - g), y: y0 + (X * Math.sin(w) + Y * Math.cos(w)) * (1 - g), z: 120 * Math.sin(i * 1.9) * (1 - g), rx: 10 * Math.sin(t * 0.9 + i), ry: 22 * Math.sin(t * 0.8 + i * 2) + 160 * g, rz: rz + g * 90, s: (hoch ? 0.94 : 1.05) * a * (1 - 0.86 * g), o: a > 0.02 && g < 1 ? 1 : 0 });
      });
      const puls = D.reduce((v, _, i) => v + 0.09 * Math.sin(klemm((t - 3.22 - i * 0.27) / 0.26) * Math.PI), 0), a = teil(t, 1.7, 2.4, feder), platz = teil(t, 5.0, 5.45, ein);
      setz(e.app, { y: y0, s: a * (1 + puls) * (hoch ? 0.94 : 1.05) + 0.5 * platz, ry: (1 - a) * 140, o: t > 1.7 ? 1 - teil(t, 5.12, 5.42) : 0, b: platz * 14 }); setz(e.stoss, { y: y0, s: 0.5 + 4 * teil(t, 5.05, 6.0), o: t > 5.05 ? 1 - teil(t, 5.1, 5.9) : 0 });
      const zu = teil(t, 7.05, 7.75, weich), auf = (i: number) => teil(t, 5.1 + i * 0.06, 6.0 + i * 0.06, feder);
      K.forEach(([, dx, dy], i) => { const f = auf(i), dX = hoch ? [-150, 150, -150, 150][i] : dx, dY = hoch ? [-190, -190, -10, -10][i] : dy; setz(e[`k${i}`], { x: dX * f * (1 - zu), y: y0 + (hoch ? 20 : 46) + dY * f * (1 - zu), z: 60 * Math.sin(i * 2.2), ry: 14 * Math.sin(t + i) * (1 - zu), rz: (1 - f) * 40, s: f * (1 - 0.4 * zu) * (hoch ? 1.18 : 1.24), o: t > 5.1 ? 1 - teil(t, 7.4, 7.75) : 0 }); });
      L.forEach(([, dx, dy], i) => { const f = auf(i + 3), dX = hoch ? -198 + i * 132 : dx, dY = hoch ? 158 : dy + 68; setz(e[`l${i}`], { x: dX * f * (1 - zu), y: y0 + dY * f * (1 - zu), z: 90, s: f * (1 - 0.4 * zu) * (hoch ? 1 : 1.04), o: t > 5.25 ? 1 - teil(t, 7.4, 7.75) : 0 }); });
      const f = teil(t, 7.25, 8.35), d = teil(t, 7.25, 11.2, gerade), weg = teil(t, 10.6, 11.2, ein);
      setz(e.fenster, { x: hoch ? 60 : -40, y: y0 + (hoch ? 10 : 46) + (1 - f) * 200 + weg * 90, rx: 18 - 10 * d, ry: -30 + 34 * d, rz: 5 - 6 * d, s: (hoch ? 0.86 : 0.98) * (0.6 + 0.4 * f) + 0.16 * weg, o: teil(t, 7.25, 7.6) * (1 - teil(t, 10.75, 11.15)), b: weg * 12 });
      const h = teil(t, 8.15, 9.0, feder); setz(e.tel, { x: hoch ? 150 : 330, y: y0 + (hoch ? 90 : 84) + (1 - h) * 420 + weg * 160, z: 190, rx: 12 - 6 * d, ry: -34 + 26 * d, rz: 7 - 5 * d, s: hoch ? 0.6 : 0.66, o: t > 8.1 ? 1 - teil(t, 10.75, 11.1) : 0 }); schirm(e.tel, 0, bahn(t, [[8.1, 0], [11, 1, gerade]]));
      worte(e.w1, t, 11.05, 11.7, y0, hoch ? 536 : 840); worte(e.w2, t, 11.9, 12.55, y0, hoch ? 536 : 840); worte(e.w3, t, 12.75, 13.35, y0, hoch ? 536 : 840); worte(e.w4, t, 13.5, 14.5, y0, hoch ? 536 : 840); void aus; void da; void stil; void klein;
    },
  };
};

/** Handy: drei Ansichten im Himmel, dann blättert eine durch die App. */
export const handy: Bau = ({ kern, hinten, x, hoch }) => {
  hinten.innerHTML = `<img src="/media/neu/spot-himmel.webp?v=1" alt="">`;
  const himmel = hinten.firstElementChild as HTMLElement, y0 = hoch ? -64 : -44, W = hoch ? 108 : 150, L = ["plan", "heute", "team"];
  const e = bau(kern, { ...Object.fromEntries(L.map((n, i) => [`t${i}`, telefon([n])])), gross: telefon(["heute", "objekte", "zettel", "live"]), w1: wort(x.plan, W), w2: wort(x.zeiten, W), w3: wort(x.chat, W), w4: wort(x.tasche, hoch ? 60 : 108), app: zeichen } as Record<string, string>);
  return {
    farben: null,
    setzen(t) {
      stil(himmel, "transform", `scale(1.16) translate(${(3.2 * Math.sin((t / 15) * 2 * Math.PI)).toFixed(3)}%, ${(1.6 * Math.cos((t / 15) * 2 * Math.PI)).toFixed(3)}%)`);
      const an = teil(t, 0.1, 1.7), kreis = bahn(t, [[0, -0.9], [5.4, 2.55, gerade]]), ab = teil(t, 4.7, 5.5, ein), R = hoch ? 230 : 330;
      L.forEach((_, i) => { const w = kreis + (i * Math.PI * 2) / 3, vorn = Math.cos(w); setz(e[`t${i}`], { x: Math.sin(w) * R * (0.4 + 0.6 * an), y: y0 + 58 + (1 - an) * (380 + i * 90) + ab * 700 + 8 * Math.sin(t * 1.4 + i), z: vorn * R - R - 80, rx: 5, ry: Math.sin(w) * -34 + Math.sin(t * 0.7) * 5, rz: Math.sin(w) * -5, s: hoch ? 0.92 : 0.96, o: t < 5.6 ? 1 : 0, b: 0 }); stil(e[`t${i}`], "z-index", String(10 + Math.round(vorn * 5))); schirm(e[`t${i}`], 0, (t * 0.24 + i * 0.3) % 1); });
      const g = teil(t, 5.0, 6.3), geht = teil(t, 10.55, 11.2, ein), d = teil(t, 5.0, 11.2, gerade);
      setz(e.gross, { x: (hoch ? 0 : 0) + 14 * Math.sin(t), y: y0 + (hoch ? 96 : 118) + (1 - g) * 700 - geht * 60, z: 0, rx: 16 - 12 * g + 4 * d, ry: 34 - 60 * d, rz: -9 + 14 * d, s: (hoch ? 1.04 : 1.2) + 0.12 * d - 0.6 * geht, o: t > 4.9 ? 1 - teil(t, 10.85, 11.2) : 0, b: geht * 10 });
      schirm(e.gross, teil(t, 6.6, 7.15, weich) + teil(t, 7.85, 8.4, weich) + teil(t, 9.1, 9.65, weich), bahn(t, [[5, 0], [8, 1, gerade], [8.01, 0], [11, 1, gerade]]));
      const z = teil(t, 10.95, 11.6, feder), zw = teil(t, 12.0, 12.35, ein); setz(e.app, { y: y0, s: z * (hoch ? 0.94 : 1.05) + zw * 0.4, ry: (1 - z) * -120, o: t > 10.95 ? 1 - teil(t, 12.05, 12.35) : 0, b: zw * 12 });
      worte(e.w1, t, 12.15, 12.6, y0, hoch ? 536 : 840); worte(e.w2, t, 12.75, 13.2, y0, hoch ? 536 : 840); worte(e.w4, t, 13.35, 14.5, y0, hoch ? 536 : 840); setz(e.w3, { o: 0 });
    },
  };
};

const PLUS = TEAM_PREIS_EUR_PRO_PERSON ?? 0, ULTRA = ULTRA_PREIS_EUR_PRO_PERSON ?? 0;
/** Preise: drei Zahlen, drei Karten. Netto und Mindestpreis stehen immer dabei. */
export const preise: Bau = ({ kern, x, lang, hoch }) => {
  const y0 = hoch ? -64 : -44, G = hoch ? 230 : 330, nach = lang === "en" ? "" : " €", vor = lang === "en" ? "€" : "", K: [string, string, string, string][] = [["Free", "0", x.immer, "linear-gradient(160deg,#5d6b8f,#2a3350)"], ["Plus", String(PLUS), x.ab.replace("{p}", String(TEAM_MINDEST_EUR)), "linear-gradient(160deg,#3f97ff,#1257d8)"], ["Ultra", String(ULTRA), x.ab.replace("{p}", String(ULTRA_MINDEST_EUR)), "linear-gradient(150deg,#ff9a5c,#f0468c 42%,#5a2bd8)"]];
  const e = bau(kern, {
    zahl: `<span class="${s.zahl}" style="font-size:${G}px;color:#fff"></span>`, n0: klein("Free", "#fff"), n1: klein("Plus", "#fff"), n2: klein("Ultra", "#fff"), u0: klein(x.immer, "rgb(255 255 255 / .86)"), u1: klein(x.je, "rgb(255 255 255 / .86)"),
    ...Object.fromEntries(K.map(([n, p, u, f], i) => [`k${i}`, `<div class="${s.preis}" style="background:${f}"><b>${n}</b><span><strong>${vor}${p}${nach}</strong><small>${roh(i ? x.je : u)}</small>${i ? `<small>${roh(u)}</small>` : ""}</span></div>`])), w1: wort(x.kuendbar, hoch ? 58 : 108), w2: wort(x.mit, hoch ? 84 : 140), w3: wort(x.einrichtung, hoch ? 72 : 128),
  } as Record<string, string>);
  const z = e.zahl.firstElementChild as HTMLElement;
  return {
    farben: { c: ["#2a0f8f", "#d92b8a", "#0b0636", "#ff8f4d"], r: 0.2, k: 2.4, s: 4.2, korn: 0.66 },
    setzen(t) {
      const a = teil(t, 0.1, 0.9), o = teil(t, 5.45, 6.0, ein);
      rolle(z, bahn(t, [[1.75, 0], [2.55, PLUS, weich], [3.6, PLUS], [4.35, ULTRA, weich]]), `${vor}##${nach}`);
      const erste = z.querySelector<HTMLElement>(`.${s.ziffer}`)!; const breit = teil(t, 1.75, 2.35, weich); stil(erste, "max-width", `${(breit * 0.72).toFixed(3)}em`); stil(erste, "opacity", breit.toFixed(2)); stil(erste, "padding", breit < 0.05 ? "0" : "");
      setz(e.zahl, { y: y0 + (1 - a) * 130 - o * 60, s: (0.86 + 0.14 * a) * (1 + 0.05 * teil(t, 1, 5.4, gerade)) * (1 - 0.4 * o), rx: (1 - a) * -40, o: teil(t, 0.1, 0.45) * (1 - teil(t, 5.6, 6.0)), b: (1 - a) * 14 + o * 16 });
      const oben = y0 - G * 0.64, unten = y0 + G * 0.62; ([[e.n0, 0.6, 1.7], [e.n1, 1.95, 3.6], [e.n2, 3.75, 5.4]] as const).forEach(([el, b, c]) => { const i = teil(t, b, b + 0.4); setz(el, { y: oben + (1 - i) * 30 - teil(t, c, c + 0.3, ein) * 30, s: 1.5, o: da(t, b, b + 0.3, c, c + 0.25) }); });
      setz(e.u0, { y: unten, s: hoch ? 0.95 : 1.1, o: da(t, 0.8, 1.2, 1.6, 1.9) }); setz(e.u1, { y: unten, s: hoch ? 0.95 : 1.1, o: da(t, 2.3, 2.7, 5.3, 5.6) });
      const zu = teil(t, 10.3, 10.95, ein); K.forEach((_, i) => { const f = teil(t, 5.75 + i * 0.16, 6.85 + i * 0.16), n = i - 1, d = teil(t, 5.8, 10.9, gerade), hebt = klemm(1 - Math.abs(t - 7.7 - i * 0.75) / 0.6); setz(e[`k${i}`], { x: n * (hoch ? 150 : 284) * f, y: y0 + 26 + (1 - f) * 560 + (hoch ? Math.abs(n) * 18 : 0) - 26 * weich(hebt) + zu * 620, z: hoch ? -Math.abs(n) * 90 + 60 * hebt : 50 * hebt, rx: (1 - f) * 50, ry: n * (hoch ? -18 : -16) * (1 - 0.5 * d) + (1 - f) * 60, rz: n * (hoch ? 7 : 3), s: 0.96, o: t > 5.7 ? 1 : 0 }); if (hoch) stil(e[`k${i}`], "z-index", String(i === 1 ? 3 : 2 - Math.abs(n) + Math.round(hebt * 4))); });
      worte(e.w1, t, 10.85, 11.95, y0, hoch ? 536 : 840); worte(e.w2, t, 12.15, 13.1, y0, hoch ? 536 : 840); worte(e.w3, t, 13.3, 14.5, y0, hoch ? 536 : 840); void haken; void aus;
    },
  };
};
