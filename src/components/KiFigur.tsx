"use client";

import { useEffect, useRef, useState } from "react";
import Iris, { type IrisState, type IrisTone } from "./Iris";

/**
 * KiFigur — das Gesicht der Schifta-KI ist jetzt IRIS, die originale
 * Netz-Kugel aus Festag (AvenOrb.swift), 1:1 nach TS/Canvas portiert
 * (siehe Iris.tsx). Der alte Blob + der Punkte-Cluster sind ersetzt;
 * diese Komponente bleibt als dünne Hülle mit der bisherigen API
 * bestehen, damit alle Einsatzstellen unverändert weiterlaufen.
 *
 * Zustände: ruhig → idle, sprechen → speaking, denken → thinking,
 * hoeren → listening (Scheibe). Variante „weiss" = helle Punkte für
 * dunkle Flächen; „blau"/„tinte" = Schifta-Blau/Violett.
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
  tinte: "blau",
  blau: "blau",
  weiss: "weiss",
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
    const measure = () => setSize(Math.round(el.clientWidth || el.clientHeight || 0));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <span
      ref={ref}
      role="img"
      aria-label="Iris, die Schifta-KI"
      className={`inline-flex items-center justify-center ${className}`}
      style={style}
    >
      {size > 0 && (
        <Iris state={STATE[zustand]} tone={TONE[variante]} size={size} spell={spell} level={level} />
      )}
    </span>
  );
}
