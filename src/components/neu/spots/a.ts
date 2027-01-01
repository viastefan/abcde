import { KORN, blau } from "@/lib/korn";
import { aus, bahn, da, ein, feder, gerade, klemm, passt, setz, stil, teil, text, weich } from "./takt";
import { S, bau, haken, klein, kopf, roh, rolle, schirm, telefon, wort, type Bau } from "./teile";
import s from "./spots.module.css";

const NELLO = `<div class="${s.nello}"><img src="/media/nello/hand.webp" alt="" data-hand style="left:74.78%;top:31.64%;width:23.79%;transform-origin:24% 82%"><img src="/media/nello/koerper.webp" alt="" style="left:0;top:0;width:100%"><img src="/media/nello/arm.webp" alt="" data-arm style="left:82.49%;top:58.27%;width:16.74%"><img src="/media/nello/auge-l.webp" alt="" data-auge style="left:30.95%;top:25.82%;width:7.49%"><img src="/media/nello/auge-r.webp" alt="" data-auge style="left:45.7%;top:25.73%;width:7.71%"></div>`;

/** Am Handy schreibt sich die Frage groß und weiß direkt auf den Grund, dann rückt sie nach oben und die drei Leute kommen als breite Zeilen (Stefan, 01.01.2027: die kleine Schrift im Feld war dort nicht zu lesen). */
const nelloHoch = (kern: HTMLElement, x: Parameters<Bau>[0]["x"]) => {
  const e = bau(kern, {
    frage: `<div class="${s.sagt}"><em data-tipp></em><u data-strich></u><em data-rest></em></div>`,
    reihen: `<div class="${s.reihenH}">${([["Marco", x.nein1], ["Anna", x.nein2], ["Lena", x.ja]] as const).map(([n, g], i) => `<div class="${s.reihe}" data-r${i === 2 ? " data-ja" : ""}>${kopf(n, 72)}<b>${n}</b><small>${roh(g)}</small>${i === 2 ? `<span data-ok>${haken(46)}</span>` : ""}</div>`).join("")}</div>`,
  });
  const q = (w: HTMLElement, k: string) => w.querySelector<HTMLElement>(k)!, tipp = q(e.frage, "[data-tipp]"), rest = q(e.frage, "[data-rest]"), strich = q(e.frage, "[data-strich]"), r = [...e.reihen.querySelectorAll<HTMLElement>("[data-r]")], ok = q(e.reihen, "[data-ok]");
  return (t: number) => {
    const n = Math.round(x.frage.length * teil(t, 0.55, 2.9, gerade)), hoch = teil(t, 3.35, 4.25, weich), weg = teil(t, 6.95, 7.5, ein), h = e.frage.offsetHeight, s2 = 1 - 0.42 * hoch;
    text(tipp, x.frage.slice(0, n)); text(rest, x.frage.slice(n)); stil(strich, "opacity", t > 3.3 ? "0" : t > 0.5 && t < 2.95 ? "1" : Math.floor(t * 2.4) % 2 ? "0" : "1");
    setz(e.frage, { x: 8 - 270 * (1 - s2), y: -20 * (1 - hoch) + hoch * (-286 + (h * s2) / 2), s: s2, o: teil(t, 0.1, 0.5) * (1 - weg) });
    setz(e.reihen, { y: 10, s: 1 + 0.3 * weg, o: t > 4 ? 1 - teil(t, 7.25, 7.5) : 0 });
    r.forEach((z, i) => {
      const w = teil(t, 4.15 + i * 0.22, 4.95 + i * 0.22), matt = i < 2 ? teil(t, 5.55 + i * 0.16, 5.95 + i * 0.16, weich) : 0, hebt = i === 2 ? teil(t, 5.95, 6.5, feder) : 0;
      stil(z, "opacity", (w * (1 - 0.5 * matt)).toFixed(3)); stil(z, "transform", `translateY(${((1 - w) * 70).toFixed(1)}px) scale(${(1 - 0.03 * matt).toFixed(4)})`);
      if (i === 2) stil(z, "box-shadow", `0 30px 50px -24px rgb(3 14 80 / ${(0.7 * hebt).toFixed(2)})`);
    });
    stil(ok, "transform", `scale(${teil(t, 6.05, 6.6, feder).toFixed(3)})`); stil(ok, "display", t > 6.02 ? "block" : "none");
  };
};

/** Nello: eine Frage, drei Leute, eine Antwort. Der Grund bleibt die ganze Zeit derselbe, nichts deckt ihn zu (Stefan, 31.12.2026). */
export const nello: Bau = ({ kern, x, hoch }) => {
  const m = hoch ? 0.838 : 1, y0 = hoch ? -70 : -44, W = hoch ? 118 : 164, PL = hoch ? 536 : 840;
  const am = hoch ? nelloHoch(kern, x) : null, e = bau(kern, {
    huelle: `<div class="${s.huelle}" data-h style="overflow:hidden"><div style="padding:12px"><div class="${s.eingabe}">${S}<path d="M12 5v14M5 12h14"/></svg><span><em data-tipp style="font-style:normal"></em><u data-strich></u></span><i data-los>${S}<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg></i></div></div><div style="padding:14px 34px 16px"><span class="${s.denkt}" data-denkt>${roh(x.schaut)}</span></div><div style="display:grid;gap:10px;padding:0 12px 14px">${([["Marco", x.nein1], ["Anna", x.nein2], ["Lena", x.ja]] as const).map(([n, g], i) => `<div class="${s.reihe}" data-r${i === 2 ? " data-ja" : ""}>${kopf(n, 58)}<b>${n}</b><small>${roh(g)}</small>${i === 2 ? `<span data-ok>${haken(42)}</span>` : ""}</div>`).join("")}</div></div>`,
    kreis: `<div class="${s.ring}" style="background:none;box-shadow:inset 0 0 0 4px #fff"></div>`,
    w1: wort(x.lena, W), w2: wort(x.zeit, W * 0.82), w3: wort(x.erledigt, W * 0.82), hk: haken(hoch ? 104 : 128).replace('style="', 'style="background:#fff;color:#1f7af0;'),
    welle: `<div class="${s.ring}" style="background:none;box-shadow:inset 0 0 0 4px #fff"></div>`, figur: NELLO,
  });
  const q = (k: string) => e.huelle.querySelector<HTMLElement>(k)!, H = q("[data-h]"), tipp = q("[data-tipp]"), strich = q("[data-strich]"), los = q("[data-los]"), denkt = q("[data-denkt]"), r = [...e.huelle.querySelectorAll<HTMLElement>("[data-r]")], ok = q("[data-ok]");
  const augen = [...e.figur.querySelectorAll<HTMLElement>("[data-auge]")], hand = e.figur.querySelector<HTMLElement>("[data-hand]")!, arm = e.figur.querySelector<HTMLElement>("[data-arm]")!;
  return {
    farben: KORN.blau,
    setzen(t) {
      am?.(t);
      const an = teil(t, 0.15, 1.25), auf = teil(t, 3.45, 4.35, weich), h = 116 + 340 * auf, weg = teil(t, 6.95, 7.5, ein);
      setz(e.huelle, { y: y0 + (1 - an) * 130, rx: (1 - an) * 34, s: m * (0.84 + 0.16 * an) * (1 + 0.05 * teil(t, 1.2, 6.6, gerade) + 0.5 * weg), o: am ? 0 : teil(t, 0.15, 0.6) * (1 - teil(t, 7.25, 7.5)) });
      stil(H, "height", `${h.toFixed(1)}px`);
      text(tipp, x.frage.slice(0, Math.round(x.frage.length * teil(t, 1.05, 3.0, gerade)))); stil(strich, "opacity", t > 3.3 ? "0" : t > 1 && t < 3.05 ? "1" : Math.floor(t * 2.4) % 2 ? "0" : "1");
      stil(los, "transform", `scale(${bahn(t, [[0, 0.7], [2.9, 0.7], [3.15, 1, feder], [3.3, 0.8], [3.7, 1, feder]]).toFixed(3)})`); stil(los, "opacity", (0.35 + 0.65 * teil(t, 2.8, 3.1)).toFixed(2));
      stil(denkt, "background-position", `${(100 - ((t * 60) % 100)).toFixed(1)}% 0`); stil(denkt, "opacity", teil(t, 3.8, 4.2).toFixed(2));
      r.forEach((z, i) => {
        const w = teil(t, 4.15 + i * 0.22, 4.95 + i * 0.22), matt = i < 2 ? teil(t, 5.55 + i * 0.16, 5.95 + i * 0.16, weich) : 0, hebt = i === 2 ? teil(t, 5.95, 6.5, feder) : 0;
        stil(z, "opacity", (w * (1 - 0.62 * matt)).toFixed(3)); stil(z, "transform", `translateY(${((1 - w) * 60).toFixed(1)}px) scale(${(1 - 0.03 * matt).toFixed(4)})`);
        if (i === 2) stil(z, "box-shadow", `inset 0 0 0 ${(3 * hebt).toFixed(1)}px #1f7af0, 0 26px 44px -22px rgb(10 60 180 / ${(0.6 * hebt).toFixed(2)})`);
      });
      stil(ok, "transform", `scale(${teil(t, 6.05, 6.6, feder).toFixed(3)})`); stil(ok, "display", t > 6.02 ? "block" : "none");
      // Von Lenas Gesicht läuft ein Ring über das ganze Feld
      const k = teil(t, 7.0, 8.0); setz(e.kreis, { x: (am ? -214 : -276 * m) * (1 - k), y: am ? 112 * (1 - k) : y0 + 176 * m * (1 - k), s: 0.2 + 4.2 * k, o: t > 7 ? 0.8 * (1 - teil(t, 7.3, 7.95)) : 0 });
      const w = (el: HTMLElement, a: number, b: number, dx = 0) => { const i = teil(t, a, a + 0.6), o = teil(t, b, b + 0.4, ein); setz(el, { x: dx, y: y0 + 10 + (1 - i) * 90 - o * 90, o: teil(t, a, a + 0.3) * (1 - teil(t, b + 0.1, b + 0.4)), b: (1 - i) * 14 + o * 14, s: passt(el, PL) * (0.94 + 0.06 * i + 0.03 * teil(t, a, b, gerade)) }); };
      w(e.w1, 7.65, 8.75); w(e.w2, 9.0, 10.15);
      const f = teil(t, 10.4, 11.0), halb = e.w3.offsetWidth / 2, dx = hoch ? 0 : (halb + 78) * f, gross = teil(t, 11.75, 12.45, ein);
      setz(e.w3, { x: hoch ? 0 : 78, y: y0 + 10 + (hoch ? 84 : 0) + (1 - f) * 80, o: teil(t, 10.4, 10.7) * (1 - teil(t, 11.75, 12.05)), b: (1 - f) * 14 });
      setz(e.hk, { x: hoch ? 0 : -dx + 78 - 24, y: y0 + 10 - (hoch ? 60 : 0), s: teil(t, 10.55, 11.15, feder) * (1 + 0.1 * Math.sin(klemm((t - 11.2) / 0.4) * Math.PI)) * (1 + 0.7 * gross), rz: (1 - teil(t, 10.55, 11.15)) * -80, o: t > 10.55 ? 1 - teil(t, 11.75, 12.1) : 0, b: gross * 12 });
      const wv = teil(t, 11.75, 12.8); setz(e.welle, { x: (hoch ? 0 : -dx + 54) * (1 - wv), y: y0 * (1 - wv), s: 0.4 + 4 * wv, o: t > 11.75 ? 0.8 * (1 - teil(t, 12.05, 12.75)) : 0 });
      const n = teil(t, 12.25, 13.25, feder), ab = teil(t, 14.2, 14.8, ein), wink = klemm((t - 12.9) / 0.4) * (1 - klemm((t - 14) / 0.3));
      setz(e.figur, { x: hoch ? 0 : 40, y: (hoch ? 90 : 96) + (1 - n) * 560 + ab * 560, rz: (1 - n) * 9 + Math.sin(t * 2.4) * 1.4, s: hoch ? 1.02 : 1.08, o: t > 12.2 ? 1 : 0 });
      stil(hand, "transform", `rotate(${(38 - 38 * wink + Math.sin(t * 13) * 13 * wink).toFixed(1)}deg) scale(${(0.3 + 0.7 * wink).toFixed(3)})`); stil(hand, "opacity", wink > 0.05 ? "1" : "0"); stil(arm, "opacity", wink > 0.05 ? "0" : "1");
      const zu = Math.abs(((t * 1.0) % 1.9) - 1.5) < 0.06 ? 0.08 : 1; for (const a of augen) stil(a, "transform", `scaleY(${zu})`);
    },
  };
};

/** Schicht: Handy, ein Tipp, die Uhr läuft. */
export const schicht: Bau = ({ kern, hinten, x, hoch }) => {
  hinten.innerHTML = `<img src="/photos/neu/schicht-start-mann.webp" alt="" style="object-position:${hoch ? "60%" : "50%"} 40%"><i style="position:absolute;inset:0;background:linear-gradient(200deg,rgb(60 130 255 / .12),rgb(10 18 50 / .5))"></i>`;
  const foto = hinten.firstElementChild as HTMLElement, y0 = hoch ? -60 : -40, G = hoch ? 178 : 250;
  const e = bau(kern, {
    tel: telefon(["heute", "schicht"]), welle: `<div class="${s.kreis}" style="width:200px;height:200px;box-shadow:inset 0 0 0 5px #fff"></div>`, tipp: `<div class="${s.tipp}"></div>`,
    push: `<div class="${s.push}"><img src="/icons/icon-192.png?v=101" alt=""><span><b>${roh(x.gestartet)}<time>06:02</time></b><small>Praxis Dr. Sommer</small></span></div>`,
    uhr: `<span class="${s.zahl}" style="font-size:${G}px;color:var(--schrift)"></span>`, wort: wort(x.laeuft, hoch ? 128 : 176), balken: `<div style="display:flex;align-items:center;gap:12px;height:120px">${"<i data-b style='width:14px;height:100%;border-radius:9px;background:#fff'></i>".repeat(5)}</div>`,
  });
  const zahl = e.uhr.firstElementChild as HTMLElement, b = [...e.balken.querySelectorAll<HTMLElement>("[data-b]")];
  return {
    farben: blau(3.6, 1.6, 5.4, 1.9),
    setzen(t) {
      const zu = teil(t, 6.0, 6.7, weich), auf = teil(t, 14.35, 15, weich), bild = t < 10 ? 1 - zu : auf;
      stil(hinten, "opacity", bild.toFixed(3)); stil(foto, "transform", `scale(${(1.06 + 0.09 * Math.min(1, t / 6.7) + (t > 10 ? -0.09 : 0) + 0.3 * zu * (t < 10 ? 1 : 0)).toFixed(4)})`); stil(foto, "filter", `blur(${bahn(t, [[0, 0], [1.9, 0], [2.7, 9], [4.1, 9], [5, 0]]).toFixed(1)}px)`);
      const X = hoch ? 0 : 205, an = teil(t, 0.1, 1.5), nah = bahn(t, [[1.9, 0], [2.85, 1, weich], [4.15, 1], [5.05, 0, weich]]), zweit = teil(t, 4.15, 5.1, weich), geht = teil(t, 5.85, 6.55, ein), Z = hoch ? 1.62 : 1.95, wieder = teil(t, 11.5, 12.7), raus = teil(t, 14.2, 14.85, ein);
      if (t < 8) setz(e.tel, { x: (X * (1 - zweit) - (hoch ? 0 : 215) * zweit) * (1 - nah) + (1 - an) * 330, y: (y0 + 46 + (hoch ? 70 : 0)) * (1 - nah) - 23 * Z * nah + (1 - an) * 420 + geht * 760, /* geht nach unten: links steht der Name */ rx: (10 + (1 - an) * 26) * (1 - nah), ry: ((-24 + 48 * zweit) - (1 - an) * 40) * (1 - nah) + geht * 30, rz: ((5 - 9 * zweit) + (1 - an) * 14) * (1 - nah), s: (hoch ? 0.94 : 0.98) * (1 - nah) + Z * nah });
      else setz(e.tel, { x: hoch ? 0 : 10, y: (hoch ? 60 : 88) + (1 - wieder) * 640 + raus * 700, rx: 14 - 10 * wieder, ry: -30 + 44 * teil(t, 11.5, 14.6, gerade), rz: 5 - 8 * teil(t, 11.5, 14.6, gerade), s: hoch ? 1.02 : 1.14, o: t > 11.4 ? 1 : 0 });
      schirm(e.tel, t > 8 ? 1 : teil(t, 3.55, 4.15, weich), bahn(t, [[0, 0], [1.9, 1, gerade], [4, 0], [6.4, 1, gerade], [11.5, 0], [14.6, 1, gerade]]));
      setz(e.tipp, { x: 60, y: 8 + (1 - teil(t, 2.75, 3.15)) * 120, s: bahn(t, [[2.7, 1], [3.2, 1], [3.36, 0.72], [3.6, 1]]), o: da(t, 2.75, 3.05, 3.5, 3.75) });
      setz(e.welle, { x: 60, y: 8, s: 0.2 + 2.2 * teil(t, 3.36, 4.0), o: t > 3.36 ? 1 - teil(t, 3.4, 4.0) : 0 });
      const p = teil(t, 4.75, 5.55, feder); setz(e.push, { x: hoch ? 0 : 128, y: (hoch ? -245 : -120) - (1 - p) * 60, z: 90, s: (hoch ? 0.94 : 0.92) * (0.8 + 0.2 * p) - 0.1 * geht, rx: (1 - p) * -30, o: teil(t, 4.75, 5.0) * (1 - teil(t, 5.95, 6.25)), b: geht * 8 });
      const u = teil(t, 6.55, 7.25), uw = teil(t, 9.75, 10.2, ein);
      rolle(zahl, bahn(t, [[6.7, 558], [7.35, 558], [7.75, 559, weich], [8.05, 559], [8.55, 600, weich], [8.7, 600], [9.05, 602, weich]]), "##:##");
      setz(e.uhr, { y: y0 + (1 - u) * 120 - uw * 110, rx: (1 - u) * -50, s: 0.86 + 0.14 * u + 0.07 * teil(t, 7, 9.8, gerade), o: teil(t, 6.55, 6.9) * (1 - teil(t, 9.85, 10.2)), b: (1 - u) * 12 + uw * 16 });
      const l = teil(t, 10.15, 10.7), lw = teil(t, 11.35, 11.8, ein), nb = e.wort.offsetWidth / 2;
      setz(e.wort, { x: 62, y: y0 + (1 - l) * 90 - lw * 120, o: teil(t, 10.15, 10.45) * (1 - teil(t, 11.45, 11.8)), b: (1 - l) * 12 + lw * 14 });
      setz(e.balken, { x: 62 - nb - 74, y: y0 + 8 - lw * 120, s: (hoch ? 0.72 : 1) * teil(t, 10.3, 10.85, feder), o: t > 10.3 ? 1 - teil(t, 11.45, 11.8) : 0 });
      b.forEach((i, n) => stil(i, "transform", `scaleY(${(0.28 + 0.72 * Math.abs(Math.sin(t * 5.2 + n * 1.1))).toFixed(3)})`));
    },
  };
};

const HASH = "d86573 4e0acc ffb3bf b8328b 929d88 a71c04 30e9d2 6bf518 c4470a".split(" ");
/** Protokoll: ein Band aus Einträgen, daraus wird ein Blatt, das Schloss geht zu. */
export const protokoll: Bau = ({ kern, x, hoch }) => {
  const y0 = hoch ? -64 : -44, W = hoch ? 112 : 156, zeiten: [string, string][] = [["06:02", x.start], ["09:30", x.pause], ["14:02", x.ende], ["06:00", x.start], ["10:15", x.pause], ["13:30", x.ende], ["17:01", x.start], ["19:00", x.ende], ["05:58", x.start]];
  const e = bau(kern, {
    band: `<div style="display:grid;gap:18px;transform-style:preserve-3d">${zeiten.map(([z, n], i) => `<div class="${s.zeile}" data-z><span data-ok>${haken(40)}</span><time>${z}</time><span>${roh(n)}</span><code>${HASH[i]}</code></div>`).join("")}</div>`,
    blatt: `<div class="${s.blatt}"><h4>${roh(x.proto)}</h4>${([[x.start, "06:02"], [x.pause, "09:30"], [x.ende, "14:02"]] as const).map(([a, b]) => `<p data-p><span>${roh(a)}</span><b>${b}</b></p>`).join("")}<p data-p style="font-size:34px;border-top:3px solid #17181b;margin-top:26px;padding-top:22px;letter-spacing:-.05em"><b>7 h 30 min</b></p></div>`,
    schloss: `<div class="${s.schloss}"><svg viewBox="0 0 100 100" fill="none"><path data-buegel d="M30 46V30a20 20 0 0 1 40 0v16" stroke="#fff" stroke-width="9" stroke-linecap="round"/><rect x="16" y="44" width="68" height="50" rx="15" fill="#fff"/><circle cx="50" cy="66" r="6.5" fill="#1a3fd0"/><path d="M50 68v10" stroke="#4a35d6" stroke-width="6" stroke-linecap="round"/></svg></div>`,
    hash: `<span class="${s.kleintext}" data-hash style="font:520 ${hoch ? 26 : 30}px ui-monospace,Menlo,monospace;color:rgb(255 255 255 / .85);letter-spacing:.01em"></span>`, titel: klein(x.pruef), w1: wort(x.stimmt, W), w2: wort(x.alles, W),
  });
  const z = [...e.band.querySelectorAll<HTMLElement>("[data-z]")], p = [...e.blatt.querySelectorAll<HTMLElement>("[data-p]")], buegel = e.schloss.querySelector<SVGElement>("[data-buegel]")!, hash = e.hash.firstElementChild as HTMLElement;
  return {
    farben: blau(2.4, 0.4, 1.2, 1.7),
    setzen(t) {
      const an = teil(t, 0.05, 1.3), eng = teil(t, 4.9, 5.75, weich), hoehe = 104;
      setz(e.band, { x: (hoch ? 10 : 30) * (1 - eng), y: y0 + bahn(t, [[0, 330], [5.1, -300, gerade], [5.8, 0, weich]]), z: -120 + 40 * an, rx: 50 * (1 - eng), ry: 8 * (1 - eng), rz: -24 * (1 - eng), s: (hoch ? 0.92 : 1.12) * (1 - 0.5 * eng), o: teil(t, 0.05, 0.5) * (1 - teil(t, 5.45, 5.8)) });
      z.forEach((el, i) => {
        const wann = 0.75 + i * 0.5, ok = teil(t, wann, wann + 0.4, feder), stapel = eng * -(i - 4) * hoehe;
        stil(el, "transform", `translateY(${stapel.toFixed(1)}px) translateZ(${(18 * Math.sin(klemm((t - wann) / 0.5) * Math.PI)).toFixed(1)}px)`);
        const k = el.firstElementChild as HTMLElement; stil(k, "transform", `scale(${ok.toFixed(3)})`); stil(k, "display", "grid");
      });
      const b = teil(t, 5.4, 6.4), nah = teil(t, 6.6, 8.2, weich), kipp = teil(t, 8.35, 9.2, weich);
      setz(e.blatt, { x: -(hoch ? 0 : 250) * kipp, y: y0 + 34 + (1 - b) * 120 + (hoch ? -120 : 0) * kipp, rx: (1 - b) * 46 + 8 * kipp, ry: 26 * kipp - 6 * (1 - nah), rz: -5 * kipp, s: (hoch ? 0.98 : 0.94) * (0.7 + 0.3 * b) * (1 + 0.12 * nah) * (1 - 0.3 * kipp), o: teil(t, 5.4, 5.75) * (1 - teil(t, hoch ? 8.7 : 10.7, hoch ? 9.1 : 11.1, weich)), b: teil(t, 10.7, 11.1) * 8 });
      p.forEach((el, i) => { const w = teil(t, 6.15 + i * 0.32, 6.85 + i * 0.32); stil(el, "opacity", w.toFixed(3)); stil(el, "transform", `translateX(${((1 - w) * 46).toFixed(1)}px)`); });
      const c = teil(t, 8.7, 9.45, feder), zu = teil(t, 9.75, 10.05, ein), stoss = Math.sin(klemm((t - 10.02) / 0.3) * Math.PI), sx = hoch ? 0 : 170, sw = teil(t, 10.95, 11.3, ein);
      setz(e.schloss, { x: sx, y: y0 - 34 + 7 * stoss, s: (hoch ? 1.05 : 1.12) * (0.4 + 0.6 * c) * (1 - 0.05 * stoss) + 0.4 * sw, rz: (1 - c) * -24, o: teil(t, 8.7, 8.95) * (1 - teil(t, 11.0, 11.3)), b: sw * 16 });
      buegel.setAttribute("transform", `translate(0 ${(-13 * (1 - zu)).toFixed(2)})`);
      let h = ""; const fest = Math.floor(20 * teil(t, 9.9, 10.75, gerade)), ziel = HASH.slice(0, 3).join(" "); for (let i = 0; i < ziel.length; i++) h += ziel[i] === " " || i < fest ? ziel[i] : "0123456789abcdef"[Math.floor(Math.abs(Math.sin(i * 91.7 + Math.floor(t * 22) * 17.3)) * 16)];
      text(hash, h); setz(e.hash, { x: sx, y: y0 + 136, o: da(t, 9.2, 9.6, 10.95, 11.25) }); setz(e.titel, { x: sx, y: y0 - 186, o: hoch ? 0 : da(t, 9.2, 9.6, 10.95, 11.25) });
      const w = (el: HTMLElement, a: number, c2: number) => { const i = teil(t, a, a + 0.6), o = teil(t, c2, c2 + 0.4, ein); setz(el, { y: y0 + (1 - i) * 90 - o * 90, o: teil(t, a, a + 0.3) * (1 - teil(t, c2 + 0.1, c2 + 0.4)), b: (1 - i) * 14 + o * 14, s: passt(el, hoch ? 536 : 840) * (0.96 + 0.06 * teil(t, a, c2, gerade)) }); };
      w(e.w1, 11.25, 12.5); w(e.w2, 12.75, 14.35);
    },
  };
};

/** Lohn: Stundenlohn mal Stunden, daraus rollt der Betrag, das Blatt ist freigegeben. */
export const lohn: Bau = ({ kern, x, lang, hoch }) => {
  const y0 = hoch ? -66 : -44, G = hoch ? 150 : 208, punkt = lang === "en", nach = lang === "en" ? "" : " €", vor = lang === "en" ? "€" : "";
  const e = bau(kern, {
    lohn: `<span class="${s.zahl}" style="font-size:${G}px;color:var(--schrift)"></span>`, l1: klein(x.lohn), l2: klein(x.vertrag),
    saeulen: `<div class="${s.saeulen}">${[5, 6, 7.5, 6, 8, 7, 4, 6.5, 8, 7.5, 6, 7, 5.5, 8, 6.5, 7, 7.5, 6].map((h) => `<i data-s style="height:${h * 34}px"></i>`).join("")}</div>`,
    std: `<span class="${s.zahl}" style="font-size:${G * (hoch ? 0.62 : 0.53)}px;color:var(--schrift)"></span>`, l3: klein(x.std), mal: wort("×", G * 0.5), summe: `<span class="${s.zahl}" style="font-size:${hoch ? 112 : 164}px;color:var(--schrift)"></span>`,
    tel: telefon(["zettel"]), push: `<div class="${s.push}" style="width:400px">${haken(60)}<span><b>${roh(x.frei)}</b><small>Lena Beispiel</small></span></div>`,
  });
  const Z = (k: "lohn" | "std" | "summe") => e[k].firstElementChild as HTMLElement, st = [...e.saeulen.querySelectorAll<HTMLElement>("[data-s]")], k = punkt ? "." : ",", tsd = punkt ? "," : lang === "de" ? "." : " ";
  return {
    farben: KORN.sand,
    setzen(t) {
      const a = teil(t, 0.1, 1.0), eng = teil(t, 3.2, 4.2, weich), eins = teil(t, 6.5, 7.15, ein), lx = hoch ? 0 : -236, ly = hoch ? -170 : 0;
      rolle(Z("lohn"), 1800 * teil(t, 0.3, 2.1, aus), `${vor}##${k}##${nach}`);
      setz(e.lohn, { x: lx * eng * (1 - eins), y: y0 + (1 - a) * 110 + ly * eng * (1 - eins), s: (1 - 0.5 * eng) * (0.9 + 0.1 * a) * (1 - 0.3 * eins), o: teil(t, 0.1, 0.5) * (1 - teil(t, 6.8, 7.15)), b: (1 - a) * 14 + eins * 14 });
      setz(e.l1, { x: lx * eng, y: y0 - G * (0.72 - 0.26 * eng) + ly * eng, o: da(t, 0.7, 1.1, 6.4, 6.7) }); setz(e.l2, { y: y0 + G * 0.72, o: da(t, 1.7, 2.1, 3.1, 3.4) });
      const m = teil(t, 4.0, 4.6, feder); setz(e.mal, { x: hoch ? 0 : 12, y: y0 + (hoch ? -62 : 4), s: m * (1 - eins), rz: (1 - m) * 90, o: t > 4 ? 1 - teil(t, 6.6, 6.9) : 0 });
      const b = teil(t, 4.1, 4.9), rx = hoch ? 0 : 236, ry = hoch ? 66 : 0;
      rolle(Z("std"), 1425 * teil(t, 4.3, 6.0, aus), `###${k}#`); setz(e.std, { x: rx * (1 - eins) + (1 - b) * 120, y: y0 + ry * (1 - eins), o: teil(t, 4.1, 4.5) * (1 - teil(t, 6.8, 7.15)), b: (1 - b) * 12 + eins * 14, s: 0.94 * (1 - 0.3 * eins) }); setz(e.l3, { x: rx, y: y0 - G * 0.46 + ry, o: da(t, 4.5, 4.9, 6.4, 6.7) });
      setz(e.saeulen, { x: hoch ? 0 : 0, y: hoch ? 300 : 236, s: hoch ? 0.96 : 1.5, o: 0.42 * da(t, 4.1, 4.4, 7.0, 7.4) }); st.forEach((i, n) => stil(i, "transform", `scaleY(${(teil(t, 4.15 + n * 0.05, 5.1 + n * 0.05) * (1 - teil(t, 6.5 + n * 0.02, 7.1 + n * 0.02, ein))).toFixed(3)})`));
      const u = teil(t, 7.0, 7.7), uw = teil(t, 9.7, 10.2, ein); rolle(Z("summe"), 256500 * teil(t, 7.05, 9.0, aus), `${vor}#${tsd}###${k}##${nach}`);
      setz(e.summe, { y: y0 - uw * 150, s: 1.35 - 0.35 * u + 0.05 * teil(t, 7.7, 9.7, gerade), o: teil(t, 7.0, 7.3) * (1 - teil(t, 9.8, 10.2)), b: (1 - u) * 18 + uw * 14 });
      const h = teil(t, 9.9, 11.1), raus = teil(t, 14.1, 14.8, ein), d = teil(t, 9.9, 14.8, gerade);
      setz(e.tel, { x: hoch ? 0 : -30, y: (hoch ? 40 : 70) + (1 - h) * 620 + raus * 720, rx: 12, ry: 32 - 52 * d, rz: -6 + 9 * d, s: hoch ? 1.02 : 1.12, o: t > 9.8 ? 1 : 0 }); schirm(e.tel, 0, bahn(t, [[9.8, 0], [14.6, 1, gerade]]));
      const pp = teil(t, 11.5, 12.2, feder); setz(e.push, { x: hoch ? 0 : 200, y: (hoch ? -250 : -130) - raus * 200, z: 110, s: 0.8 + 0.2 * pp, ry: (1 - pp) * 40, o: teil(t, 11.5, 11.75) * (1 - teil(t, 14.2, 14.6)) });
    },
  };
};
