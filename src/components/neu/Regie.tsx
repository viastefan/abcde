"use client";

import { useEffect } from "react";
import { CONSENT_CHANGED_EVENT, readConsent } from "@/lib/consent";

/** Bewegung für das Schild unter dem Logo und den App-Hinweis der neuen Startseite. Die Inhalte selbst kommen vom Server (NeuKopf, NeuAppHinweis). */
export default function Regie() {
  useEffect(() => {
    const kopf = document.querySelector<HTMLElement>("[data-neu-kopf]")!, karte = document.querySelector<HTMLElement>("[data-neu-app]");
    const ab = new AbortController(), o = { signal: ab.signal };
    let start = 0, bereit = false, zu = false;
    try { zu = sessionStorage.getItem("schifta-storebar") === "x"; } catch { /* egal */ }
    // App-Hinweis: am Rechner im Kopfbereich unten links, am Handy erst weiter unten, damit er nichts verdeckt. Kommt nach der Cookie-Wahl.
    // Am Rechner sitzt der Hinweis unten links unter den Tasten. Der längste Satz schiebt die Tasten am weitesten nach unten: nur zeigen, wenn selbst dann Luft bleibt.
    const tasten = document.querySelector<HTMLElement>("[data-neu-tasten]");
    const platz = () => {
      if (!karte || !tasten) return true;
      const unten = tasten.getBoundingClientRect().bottom - new DOMMatrixReadOnly(getComputedStyle(tasten).transform).m42 + window.scrollY;
      return karte.offsetTop >= unten + 14;
    };
    const satt = () => [...document.querySelectorAll<HTMLElement>("[data-satt]")].some((x) => { const q = x.getBoundingClientRect(); return q.top < 84 && q.bottom > 64; });
    const lage = () => {
      kopf.toggleAttribute("data-klar", satt()); // über einer satten Fläche hat das Glas eine klare Kante und nebelt den Abschnitt nicht ein
      const y = window.scrollY, h = window.innerHeight, breit = window.innerWidth > 820;
      // Abstand des Kopfs zum Seitenanfang statt scrollY: Chrome, Google-App und Bing am iPhone haben oben eine eigene Leiste und melden scrollY dort nicht immer ab null.
      kopf.toggleAttribute("data-oben", kopf.getBoundingClientRect().top - document.documentElement.getBoundingClientRect().top < 16);
      karte?.toggleAttribute("data-an", bereit && !zu && (breit ? y < h * 0.12 && platz() : y > h * 2.3 && y < h * 4));
    };
    const los = () => { window.clearTimeout(start); start = window.setTimeout(() => { bereit = true; const bild = karte?.querySelector<HTMLImageElement>("img[data-spaeter]"); if (bild && !zu && !bild.src) bild.src = bild.dataset.spaeter!; lage(); }, 1400); }; // das Bild im Hinweis lädt erst, wenn er dran ist
    if (readConsent()) los();
    window.addEventListener(CONSENT_CHANGED_EVENT, los, o);
    window.addEventListener("scroll", lage, { passive: true, signal: ab.signal });
    window.addEventListener("resize", lage, o);
    karte?.querySelector("button")!.addEventListener("click", () => { zu = true; lage(); try { sessionStorage.setItem("schifta-storebar", "x"); } catch { /* egal */ } }, o);
    // Die Szenen in Abschnitt 4 laufen nur, solange man sie sieht.
    const motion = document.querySelector<HTMLElement>("[data-motion]"), io = new IntersectionObserver(([e]) => motion?.toggleAttribute("data-laeuft", e.isIntersecting));
    if (motion) io.observe(motion); // auf den Unterseiten gibt es die Szenen nicht
    // Kleine Szenen ruhen außerhalb des Bildes (content-visibility). Beim ersten Ankommen starten sie mitten in ihrer Runde, dann ist die Karte nie leer (Stefan, 01.01.2027).
    const schon = new WeakSet<Element>();
    document.addEventListener("contentvisibilityautostatechange", (e) => {
      const x = e.target as HTMLElement;
      if ((e as Event & { skipped: boolean }).skipped || !x.matches?.("[data-voll]") || schon.has(x)) return;
      schon.add(x);
      const L = x.getAnimations({ subtree: true }), runde = Math.max(0, ...L.map((a) => Number(a.effect?.getTiming().duration) || 0));
      for (const a of L) a.currentTime = runde * 0.5;
    }, { capture: true, signal: ab.signal });
    lage();
    return () => { ab.abort(); io.disconnect(); window.clearTimeout(start); };
  }, []);
  return null;
}
