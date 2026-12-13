"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * Überschrift, die höchstens zwei Zeilen belegt (Stefan, 13.12.2026):
 * Sie bleibt linksbündig in max. 88 % der Breite (.h1-w) und wird nur
 * dann schrittweise kleiner, wenn der Satz sonst eine dritte Zeile
 * bräuchte. Kein Abschneiden, keine Auslassungspunkte.
 */
export default function TwoLineHeading({
  children,
  className = "",
  max,
  maxLg,
  min = 22,
}: {
  children: ReactNode;
  className?: string;
  /** Schriftgröße mobil (px). */
  max: number;
  /** Schriftgröße ab 1024 px (px). */
  maxLg?: number;
  min?: number;
}) {
  const ref = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const start = maxLg && window.innerWidth >= 1024 ? maxLg : max;
      let size = start;
      el.style.fontSize = `${size}px`;
      const lineH = () => parseFloat(getComputedStyle(el).lineHeight) || size * 1.1;
      // +0.5 Zeile Toleranz gegen Rundung (Emoji, Unterlängen).
      while (size > min && el.scrollHeight > lineH() * 2.5) {
        size -= 1;
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    const ro = new ResizeObserver(() => fit());
    if (el.parentElement) ro.observe(el.parentElement);
    return () => ro.disconnect();
  }, [children, max, maxLg, min]);

  return (
    <h2 ref={ref} className={className} style={{ fontSize: max }}>
      {children}
    </h2>
  );
}
