"use client";

/**
 * Netz-Wache für die eingebetteten Seiten in der iPhone- und Android-App (31.12.2026).
 * Fiel beim Öffnen das Netz aus, stand dort „Lege dein erstes Objekt an" oder „Keine Dokumente", obwohl nur nichts ankam:
 * wer das glaubt, legt alles doppelt an. Lesende Anfragen laufen deshalb einmal nach, und solange auf der Seite noch keine
 * einzige durchkam, meldet die Wache das. Schreibende Anfragen bleiben unberührt.
 */
export const NETZ_EVENT = "stundello:netz";
const TOT = new Set([502, 503, 504]);
let da = false;
let weg = false;

export const netzWeg = () => weg;

function melde(neu: boolean) {
  if (weg === neu) return;
  weg = neu;
  window.dispatchEvent(new CustomEvent(NETZ_EVENT));
}

if (typeof window !== "undefined" && document.documentElement.classList.contains("embed")) {
  const echt = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const anfrage = input instanceof Request ? input : null;
    const art = (init?.method || anfrage?.method || "GET").toUpperCase();
    const ziel = new URL(anfrage ? anfrage.url : String(input), window.location.href);
    if (art !== "GET" || ziel.origin !== window.location.origin || !ziel.pathname.startsWith("/api/")) return echt(input, init);
    const signal = init?.signal || anfrage?.signal;
    for (let runde = 0; ; runde++) {
      let antwort: Response | null = null;
      let fehler: unknown = null;
      try { antwort = await echt(anfrage ? anfrage.clone() : input, init); } catch (e) { fehler = e; }
      if (signal?.aborted) { if (antwort) return antwort; throw fehler; }
      if (antwort && !TOT.has(antwort.status)) { da = true; melde(false); return antwort; }
      if (runde === 0) { await new Promise((r) => setTimeout(r, 1200)); continue; }
      if (!da) melde(true);
      if (antwort) return antwort;
      throw fehler;
    }
  };
}
