"use client";

import { useEffect } from "react";
import { CONSENT_CHANGED_EVENT, readConsent } from "@/lib/consent";

/** Bewegung für Kopf und App-Hinweis der neuen Startseite. Die Inhalte selbst kommen vom Server (NeuKopf, NeuAppHinweis). */
export default function Regie() {
  useEffect(() => {
    const kopf = document.querySelector<HTMLElement>("[data-neu-kopf]")!, karte = document.querySelector<HTMLElement>("[data-neu-app]");
    const gruppen = [...kopf.querySelectorAll<HTMLElement>("[data-gruppe]")], burger = kopf.querySelector("details")!;
    const ab = new AbortController(), o = { signal: ab.signal };
    let uhr = 0, start = 0;
    const auf = (g: HTMLElement | null) => { window.clearTimeout(uhr); gruppen.forEach((x) => { x.toggleAttribute("data-auf", x === g); x.querySelector("button")!.setAttribute("aria-expanded", String(x === g)); }); };
    for (const g of gruppen) {
      g.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") auf(g); }, o);
      g.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { window.clearTimeout(uhr); uhr = window.setTimeout(() => auf(null), 160); } }, o);
      // Mit der Maus ist das Menü beim Klick schon offen: dann offen lassen.
      g.querySelector("button")!.addEventListener("click", (e) => { const maus = (e as PointerEvent).pointerType === "mouse"; auf(!maus && g.hasAttribute("data-auf") ? null : g); }, o);
      g.addEventListener("focusout", (e) => { if (e.relatedTarget && !g.contains(e.relatedTarget as Node)) auf(null); }, o);
    }
    document.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; const g = gruppen.find((x) => x.hasAttribute("data-auf")); if (g?.contains(document.activeElement)) g.querySelector("button")!.focus(); auf(null); burger.open = false; }, o);
    document.addEventListener("pointerdown", (e) => { if (!kopf.contains(e.target as Node)) { auf(null); burger.open = false; } }, o);
    kopf.addEventListener("click", (e) => { if ((e.target as Element).closest("a")) { auf(null); burger.open = false; } }, o);

    // App-Hinweis: am Rechner im Kopfbereich oben rechts, am Handy erst nach der Verwandlung, damit er nichts verdeckt. Kommt nach der Cookie-Wahl.
    let bereit = false, zu = false;
    try { zu = sessionStorage.getItem("schifta-storebar") === "x"; } catch { /* egal */ }
    const lage = () => {
      const y = window.scrollY, h = window.innerHeight, breit = window.innerWidth > 820;
      kopf.toggleAttribute("data-ab", y > h * (breit ? 2.6 : 2.4) - 90);
      karte?.toggleAttribute("data-an", bereit && !zu && (breit ? y < h * 0.12 : y > h * 2));
    };
    const los = () => { window.clearTimeout(start); start = window.setTimeout(() => { bereit = true; lage(); }, 1400); };
    if (readConsent()) los();
    window.addEventListener(CONSENT_CHANGED_EVENT, los, o);
    window.addEventListener("scroll", lage, { passive: true, signal: ab.signal });
    window.addEventListener("resize", lage, o);
    karte?.querySelector("button")!.addEventListener("click", () => { zu = true; lage(); try { sessionStorage.setItem("schifta-storebar", "x"); } catch { /* egal */ } }, o);
    lage();
    return () => { ab.abort(); window.clearTimeout(uhr); window.clearTimeout(start); };
  }, []);
  return null;
}
