"use client";

/**
 * Schreibfelder wachsen mit (L7, wie am iPhone): eine Stelle für alle mehrzeiligen Felder der App.
 * `rows` bleibt die Starthöhe, darüber wächst das Feld bis gut die halbe Fensterhöhe.
 * Felder, die sich selbst messen, tragen `data-own-grow`.
 */
import { useEffect } from "react";

function grow(el: HTMLTextAreaElement) {
  if (el.dataset.ownGrow !== undefined || !el.offsetParent) return;
  el.style.height = "";
  const need = el.scrollHeight + (el.offsetHeight - el.clientHeight);
  if (need > el.offsetHeight + 1) el.style.height = `${Math.min(need, Math.round(window.innerHeight * 0.6))}px`;
}

export default function GrowingFields() {
  useEffect(() => {
    const one = (e: Event) => { if (e.target instanceof HTMLTextAreaElement) grow(e.target); };
    // Vorausgefüllte Felder (z. B. Vertragstext) messen, sobald sie erscheinen.
    let frame = 0;
    const all = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => document.querySelectorAll("textarea").forEach(grow)); };
    const seen = new MutationObserver((list) => {
      if (list.some((m) => [...m.addedNodes].some((n) => n instanceof Element && (n.matches("textarea") || n.querySelector("textarea"))))) all();
    });
    document.addEventListener("input", one);
    document.addEventListener("focusin", one);
    seen.observe(document.body, { childList: true, subtree: true });
    all();
    return () => {
      document.removeEventListener("input", one);
      document.removeEventListener("focusin", one);
      seen.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
