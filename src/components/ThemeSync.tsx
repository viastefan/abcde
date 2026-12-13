"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { applyTheme, getThemeMode, THEME_EVENT } from "@/lib/theme";

/**
 * Hält die Theme-Wahl live: reagiert auf Änderungen aus den
 * Einstellungen (Custom Event), auf andere Tabs (storage) und —
 * im System-Modus — auf Wechsel der Geräte-Einstellung.
 *
 * BROWSER-LEISTEN-REGEL (Stefan, 11.12.2026, 16:11 Uhr, PRIO):
 * Die native Info-/Browser-Leiste (theme-color) nimmt IMMER die
 * Farbe des obersten Elements an — dafür wird die tatsächlich
 * sichtbare Hintergrundfarbe am oberen Viewport-Rand abgetastet
 * (elementFromPoint + Aufstieg bis zur ersten deckenden Fläche)
 * und bei Scrollen, Modus- und Seitenwechsel dynamisch nachgeführt.
 * Bei Glass-Flächen kommt deren (transluzente) Farbe an.
 */
export default function ThemeSync() {
  const pathname = usePathname();

  useEffect(() => {
    applyTheme(getThemeMode());
    const onChange = () => applyTheme(getThemeMode());
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    window.addEventListener(THEME_EVENT, onChange);
    window.addEventListener("storage", onChange);
    mq.addEventListener("change", onChange);
    return () => {
      window.removeEventListener(THEME_EVENT, onChange);
      window.removeEventListener("storage", onChange);
      mq.removeEventListener("change", onChange);
    };
  }, []);

  // Wechsel zwischen Website und App (Client-Navigation): die jeweils
  // gültige Wahl neu anwenden — Website hell als Standard, App wie gewählt.
  useEffect(() => {
    applyTheme(getThemeMode());
  }, [pathname]);

  useEffect(() => {
    // Next legt das theme-color-Meta beim Rendern gelegentlich NEU an
    // (Metadata aus layout.tsx). Darum hier nie ein Element merken,
    // sondern jedes Mal alle passenden Metas setzen — sonst schreibt die
    // Synchronisierung in ein verworfenes Tag und die Statusleiste springt
    // kurz auf die Vorgabe (Flackern, 14.12.2026).
    const metaProxy = {
      getAttribute: (_n?: string) => document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.getAttribute("content") ?? null,
      setAttribute: (_n: string, v: string) => {
        let list = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
        if (!list.length) {
          const m = document.createElement("meta");
          m.name = "theme-color";
          document.head.appendChild(m);
          list = [m];
        }
        for (const m of list) if (m.getAttribute("content") !== v) m.setAttribute("content", v);
        last = v;
      },
    };
    const meta = metaProxy;
    let last = "";
    let raf = 0;
    const sample = () => {
      raf = 0;
      // App (Stefan, 14.12.2026: „niemals Flackern“): oben steht immer der
      // Seitengrund. Früher wurde beim Scrollen die Farbe unter der
      // Statusleiste gemessen; liefen Karten darunter durch, sprang die
      // Leiste zwischen Karten- und Seitenfarbe hin und her.
      if (document.querySelector(".glass-header")) {
        const paper = getComputedStyle(document.documentElement).getPropertyValue("--color-paper").trim();
        if (paper && meta!.getAttribute("content") !== paper) meta!.setAttribute("content", paper);
        if (paper) return;
      }
      // Website (Stefan, 13.12.2026): die Info-Leiste trägt IMMER die
      // deckende Farbe von Kopf bzw. Seitengrund des Themes — nie eine
      // halbtransparente Mischfarbe aus dem Glas-Kopf.
      const site = document.querySelector<HTMLElement>(".site-scope");
      if (site) {
        const bg = getComputedStyle(site).backgroundColor;
        if (bg && bg !== "rgba(0, 0, 0, 0)") {
          meta!.setAttribute("content", bg);
          return;
        }
      }
      const el = document.elementFromPoint(window.innerWidth / 2, 3);
      let node: Element | null = el;
      while (node && node !== document.body) {
        const bg = getComputedStyle(node).backgroundColor;
        if (bg && bg !== "transparent" && bg !== "rgba(0, 0, 0, 0)") {
          meta!.setAttribute("content", bg);
          return;
        }
        node = node.parentElement;
      }
      // Ohne eigene Fläche oben: der Seitengrund (Token --color-paper).
      const paper = getComputedStyle(document.documentElement).getPropertyValue("--color-paper").trim();
      meta!.setAttribute(
        "content",
        paper || (document.documentElement.classList.contains("dark") ? "#161513" : "#f4f3ee"),
      );
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(sample);
    };
    sample();
    const t = setTimeout(sample, 350);
    const mo = new MutationObserver(() => {
      const cur = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.getAttribute("content");
      if (last && cur !== last) metaProxy.setAttribute("content", last);
    });
    mo.observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ["content"] });
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener(THEME_EVENT, schedule);
    return () => {
      clearTimeout(t);
      mo.disconnect();
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener(THEME_EVENT, schedule);
    };
  }, [pathname]);

  return null;
}
