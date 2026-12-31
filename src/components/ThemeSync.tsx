"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { applyTheme, getThemeMode, isSitePath, THEME_EVENT } from "@/lib/theme";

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

  // Favicon je Bereich: In der App leuchtet die Iris in Mint, auf der
  // Website bleibt das Favicon aus layout.tsx (hell/dunkel nach Gerät).
  useEffect(() => {
    const app = !isSitePath(pathname || "/");
    const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')];
    for (const l of links) {
      if (!l.dataset.siteHref) l.dataset.siteHref = l.getAttribute("href") || "";
      const size = l.getAttribute("sizes")?.split("x")[0];
      const next = app
        ? l.type === "image/svg+xml"
          ? "/favicon-app.svg?v=101"
          : `/icons/fav-app-blue-${size === "48" ? 48 : size === "16" ? 16 : 32}.png?v=83`
        : l.dataset.siteHref;
      if (l.getAttribute("href") !== next) l.setAttribute("href", next);
    }
  }, [pathname]);

  useEffect(() => {
    // Website (Stefan, 16.12.2026): KEINE Farbe fuer Statusleiste/Browserleiste
    // (iOS Safari, Android). Ohne theme-color nimmt der Browser den Seiteninhalt
    // durchscheinend; sonst blieb unten ein dunkler Balken bei hellem System-Modus.
    if (isSitePath(pathname)) {
      // Nicht entfernen, nur unwirksam machen: React verwaltet das Meta-Tag selbst und stolperte beim
      // Seitenwechsel über das fehlende Element („removeChild of null", 17.12.2026).
      // Die öffentlichen Seiten führen ihren eigenen Ton nach (neu/Leiste.tsx, Stefan, 31.12.2026: „nie weiß, immer wie der Kopf").
      const strip = () => document.querySelectorAll('meta[name="theme-color"]:not([data-leiste])').forEach((m) => m.setAttribute("name", "theme-color-aus"));
      strip();
      const mo0 = new MutationObserver(strip);
      mo0.observe(document.head, { childList: true });
      return () => mo0.disconnect();
    }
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
    /** Seitengrund, abgedunkelt wie der Schleier eines offenen Sheets. */
    const dimmed = (color: string) => {
      const a = Number(document.documentElement.dataset.sheetDim || 0);
      if (!a) return color;
      const c = document.createElement("canvas").getContext("2d");
      if (!c) return color;
      c.fillStyle = color;
      const hex = c.fillStyle as string;
      const m = /^#([0-9a-f]{6})$/i.exec(hex);
      if (!m) return color;
      const n = parseInt(m[1], 16);
      const mix = (v: number, s: number) => Math.round(v * (1 - a) + s * a);
      const r = mix((n >> 16) & 255, 12), g = mix((n >> 8) & 255, 16), b = mix(n & 255, 16);
      return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
    };
    const sample = () => {
      raf = 0;
      // Seiten mit eigener Leiste (neu/Leiste.tsx: Anmelden, Konto anlegen, Einladung): genau ihr Ton, nie Weiß (Stefan, 31.12.2026).
      const eigen = document.querySelector<HTMLElement>("[data-leiste-ton]");
      if (eigen && getComputedStyle(eigen).display !== "none") {
        meta!.setAttribute("content", getComputedStyle(eigen).backgroundColor);
        return;
      }
      // Anmelde-Schirm: Statusleiste in der Farbe des Videos.
      const authColor = document.documentElement.dataset.authColor;
      if (authColor && document.querySelector(".au-root") && !document.querySelector(".au-root.is-open")) {
        meta!.setAttribute("content", authColor);
        return;
      }
      if (document.documentElement.dataset.sheetDim !== undefined) {
        const paper = getComputedStyle(document.documentElement).getPropertyValue("--color-paper").trim();
        if (paper) {
          meta!.setAttribute("content", dimmed(paper));
          return;
        }
      }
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
        paper || (document.documentElement.classList.contains("dark") ? "#050607" : "#ffffff"),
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
    // Theme-Wechsel (auch vom System) sofort in die Statusleiste.
    const htmlMo = new MutationObserver(schedule);
    htmlMo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener(THEME_EVENT, schedule);
    window.addEventListener("schifta:sheet", schedule);
    return () => {
      window.removeEventListener("schifta:sheet", schedule);
      htmlMo.disconnect();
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
