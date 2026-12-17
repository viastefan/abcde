"use client";

import { useEffect, useRef, useState } from "react";
import Iris, { type IrisState, type IrisTone } from "./Iris";

/**
 * KiFigur — das Gesicht der Stundello-KI ist jetzt IRIS, die originale
 * Netz-Kugel aus Festag (AvenOrb.swift), 1:1 nach TS/Canvas portiert
 * (siehe Iris.tsx). Der alte Blob + der Punkte-Cluster sind ersetzt;
 * diese Komponente bleibt als dünne Hülle mit der bisherigen API
 * bestehen, damit alle Einsatzstellen unverändert weiterlaufen.
 *
 * Zustände: ruhig → idle, sprechen → speaking, denken → thinking,
 * hoeren → listening (Scheibe). Variante „weiss" = helle Punkte für
 * dunkle Flächen; „blau"/„tinte" = Stundello-Blau/Violett.
 */

export type KiFigurVariante = "tinte" | "weiss" | "blau";
export type KiFigurZustand = "ruhig" | "sprechen" | "denken" | "hoeren";

const STATE: Record<KiFigurZustand, IrisState> = {
  ruhig: "idle",
  sprechen: "speaking",
  denken: "thinking",
  hoeren: "listening",
};

const TONE: Record<KiFigurVariante, IrisTone> = {
  // GRAU-Regel (Stefan, 23:45 Uhr): Die Iris-Animation läuft NIE in
  // Blau — jede Variante rendert im dezenten Grau-Ton der Iris.
  tinte: "grau",
  blau: "grau",
  weiss: "grau",
};

export default function KiFigur({
  variante = "blau",
  zustand = "ruhig",
  spell = null,
  level = 0,
  className = "",
  style,
}: {
  variante?: KiFigurVariante;
  zustand?: KiFigurZustand;
  /** Wort, das die Iris schreibt (z. B. „Los" beim Schichtstart). */
  spell?: string | null;
  /** Stimmpegel 0..1 fürs Sprach-Panel (Stimmbänder der Iris). */
  level?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Größenmessung über rAF gedrosselt + nur bei echter Änderung in den
    // State: Ein ungedrosselter setState im ResizeObserver löst in
    // Safari/WebKit „ResizeObserver loop"-Fehler aus, die ohne
    // Fehler-Grenze die ganze Ansicht ersetzen (Absturz beim Laden).
    let raf = 0;
    let last = -1;
    const measure = () => {
      raf = 0;
      const next = Math.round(el.clientWidth || el.clientHeight || 0);
      if (next !== last) {
        last = next;
        setSize(next);
      }
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <span
      ref={ref}
      role="img"
      aria-label="Iris, die Stundello-KI"
      className={`inline-flex items-center justify-center ${className}`}
      style={style}
    >
      {size > 0 && (
        <Iris state={STATE[zustand]} tone={zustand === "denken" ? "farben" : TONE[variante]} size={size} spell={spell} level={level} />
      )}
    </span>
  );
}
