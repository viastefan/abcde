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
    // App-Hinweis: am Rechner im Kopfbereich unten links, am Handy erst nach der Verwandlung, damit er nichts verdeckt. Kommt nach der Cookie-Wahl.
    // Am Rechner sitzt der Hinweis unten links unter den Tasten. Der längste Satz schiebt die Tasten am weitesten nach unten: nur zeigen, wenn selbst dann Luft bleibt.
    const tasten = document.querySelector<HTMLElement>("[data-neu-tasten]");
    const platz = () => {
      if (!karte || !tasten) return true;
      const unten = tasten.getBoundingClientRect().bottom - new DOMMatrixReadOnly(getComputedStyle(tasten).transform).m42 + window.scrollY;
      return karte.offsetTop >= unten + 14;
    };
    const lage = () => {
      const y = window.scrollY, h = window.innerHeight, breit = window.innerWidth > 820;
      kopf.toggleAttribute("data-oben", y < 24);
      karte?.toggleAttribute("data-an", bereit && !zu && (breit ? y < h * 0.12 && platz() : y > h * 2.3 && y < h * 4));
    };
    const los = () => { window.clearTimeout(start); start = window.setTimeout(() => { bereit = true; lage(); }, 1400); };
    if (readConsent()) los();
    window.addEventListener(CONSENT_CHANGED_EVENT, los, o);
    window.addEventListener("scroll", lage, { passive: true, signal: ab.signal });
    window.addEventListener("resize", lage, o);
    karte?.querySelector("button")!.addEventListener("click", () => { zu = true; lage(); try { sessionStorage.setItem("schifta-storebar", "x"); } catch { /* egal */ } }, o);
    // Die Szenen in Abschnitt 4 laufen nur, solange man sie sieht.
    const motion = document.querySelector<HTMLElement>("[data-motion]"), io = new IntersectionObserver(([e]) => motion?.toggleAttribute("data-laeuft", e.isIntersecting));
    if (motion) io.observe(motion); // auf den Unterseiten gibt es die Szenen nicht
    lage();
    return () => { ab.abort(); io.disconnect(); window.clearTimeout(start); };
  }, []);
  return null;
}
