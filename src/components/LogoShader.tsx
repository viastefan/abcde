"use client";

import { useEffect, useMemo, useState } from "react";
import { LiquidMetal } from "@paper-design/shaders-react";
import { S_H, S_PATH, S_W } from "@/lib/brand-s";

/**
 * Das S von Stundello als flüssiges Metall in Mint (Stefan, 25.12.2026: „Logo beim Laden geil animieren",
 * Paket `@paper-design/shaders-react`). Darunter liegt immer das ruhige S, damit ohne WebGL oder mit
 * „Bewegung reduzieren" nichts fehlt. Nur für ganzseitige Ladebilder, nicht für kleine Lader in Listen.
 */
export default function LogoShader({ size = 150 }: { size?: number }) {
  const [calm, setCalm] = useState(true);
  useEffect(() => {
    setCalm(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  const src = useMemo(() => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(S_W)}" height="${S_H}" viewBox="0 0 ${S_W} ${S_H}"><path d="${S_PATH}" fill="#000"/></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }, []);
  const w = Math.round((size * S_W) / S_H);
  return (
    <span className="logo-shader" style={{ width: size, height: size }} aria-hidden>
      <svg className="logo-shader-still" width={w} height={size} viewBox={`0 0 ${S_W} ${S_H}`}>
        <defs>
          <linearGradient id="logo-shader-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#0d4a3a" />
            <stop offset="0.55" stopColor="#12b886" />
            <stop offset="1" stopColor="#3dd6a5" />
          </linearGradient>
        </defs>
        <path d={S_PATH} fill="url(#logo-shader-g)" />
      </svg>
      {!calm && (
        <LiquidMetal
          className="logo-shader-live"
          image={src}
          shape="none"
          colorBack="#00000000"
          colorTint="#2fe0a8"
          repetition={3}
          softness={0.35}
          shiftRed={0.15}
          shiftBlue={0.35}
          distortion={0.12}
          contour={0.45}
          angle={70}
          speed={0.9}
          scale={0.92}
          fit="contain"
          style={{ width: size, height: size }}
        />
      )}
    </span>
  );
}

/** Bewegte Schrift unter dem S (Vorbild spacetypegenerator.com): ein Wort nach dem anderen, Buchstabe für Buchstabe. Nie „wird geladen". */
export function KineticWords({ words, every = 1500 }: { words: string[]; every?: number }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setI((n) => (n + 1) % words.length), every);
    return () => window.clearInterval(id);
  }, [words.length, every]);
  const word = words[i] || "";
  return (
    <span className="kinetic" role="status" aria-label="Lädt">
      <span key={i} className="kinetic-word" aria-hidden style={{ ["--kin-ms" as string]: `${every}ms` }}>
        {Array.from(word).map((c, n) => (
          <span key={n} className="kinetic-letter" style={{ animationDelay: `${n * 45}ms` }}>
            {c}
          </span>
        ))}
      </span>
    </span>
  );
}
