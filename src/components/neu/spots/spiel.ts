import { wechsel } from "./b";
import { standort } from "./standort";
import { handy } from "./handy";
import { preise } from "./preise";
import { nello } from "./nello";
import { schicht } from "./schicht";
import { protokoll } from "./protokoll";
import { lohn } from "./lohn";
import { grund } from "@/lib/korn";
import { DAUER, HELL, stil } from "./takt";
import { TEXTE } from "./texte";
import type { Bau } from "./teile";
import s from "./spots.module.css";

export type SpotName = "nello" | "schicht" | "protokoll" | "lohn" | "standort" | "wechsel" | "handy" | "preise";
const BAU: Record<SpotName, Bau> = { nello, schicht, protokoll, lohn, standort, wechsel, handy, preise };

/** Stellt einen Spot in ein Feld. `setzen(t)` malt den Stand bei t Sekunden, nach 15 beginnt er von vorn. */
export function aufstellen(wurzel: HTMLElement, name: SpotName, lang: string) {
  wurzel.toggleAttribute("data-hell", HELL.includes(name));
  const el = (tag: string, k: string, wo: HTMLElement) => { const d = document.createElement(tag); d.className = k; wo.appendChild(d); return d; };
  const farbe = el("canvas", s.farbe, wurzel) as HTMLCanvasElement, hinten = el("div", s.hinten, wurzel), blende = el("div", s.blende, wurzel), raum = el("div", s.raum, blende), weit = el("div", s.raum, hinten);
  let kern = el("div", s.kern, raum), flaeche = el("div", s.kern, weit), hoch: boolean | null = null, szene: ReturnType<Bau> | null = null, letzte = 0;
  const masse = () => {
    const b = wurzel.clientWidth, h = wurzel.clientHeight; if (!b || !h) return;
    const steht = b / h < 1.12;
    const fein = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1.1e6 / (b * h))); farbe.width = Math.round(b * fein); farbe.height = Math.round(h * fein); // feines Korn auf scharfen Anzeigen, höchstens rund eine Million Punkte
    const z = (steht ? Math.min(b / 600, h / 768) : Math.min(b / 900, h / 720)).toFixed(4); stil(raum, "--z", z); stil(weit, "--z", z); // die Bühne ist immer mindestens 900 × 720 groß, hochkant 600 × 768: darauf ist die sichere Zone der Szenen gerechnet (teile.ts, zone)
    if (steht !== hoch) { hoch = steht; kern.remove(); flaeche.remove(); kern = el("div", s.kern, raum); flaeche = el("div", s.kern, weit); szene = BAU[name]({ kern, flaeche, x: TEXTE[lang] ?? TEXTE.de, lang, hoch }); }
    setzen(letzte);
  };
  const setzen = (t: number) => {
    letzte = t; if (!szene) return;
    const z = ((t % DAUER) + DAUER) % DAUER; szene.setzen(z);
    if (szene.farben && !grund(farbe, szene.farben, z)) { const [a, b, c] = szene.farben.c; farbe.style.background = `linear-gradient(120deg, ${a}, ${b} 45%, ${c})`; }
  };
  masse();
  return { setzen, masse, weg() { farbe.remove(); hinten.remove(); blende.remove(); } };
}
