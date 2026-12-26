"use client";

import { useEffect, useState } from "react";
import { ShaderMount, getShaderColorFromString } from "@paper-design/shaders-react";
import { heatmapFragmentShader, ShaderFitOptions } from "@paper-design/shaders";

/**
 * Das S beim Laden (Stefan, 25.12.2026: „nimm @paper-design/shaders-react her, um das Logo beim Laden
 * geil zu animieren"): Licht läuft als Wärme durch das S (Heatmap-Shader von Paper).
 *
 * Die Vorlage für den Shader (public/brand/stundello-s-waerme.png: R = Kontur, G = Schein außen,
 * B = Schein innen) ist vorab gerechnet. Zur Laufzeit dauert das Aufbereiten des Logos ein bis zwei
 * Sekunden, länger als das ganze Startbild. Das ruhige S steht sofort da und bleibt stehen; der Shader
 * legt sein Licht darüber, sobald WebGL und die Vorlage bereit sind. So ist das S nie weg, auch ohne WebGL.
 */
const VORLAGE = "/brand/stundello-s-waerme.png";
/** Die Zeichenfläche ist um diesen Faktor größer als das S, damit der Schein außen Platz hat; der Shader zeichnet das S entsprechend kleiner (u_scale). */
const RAND = 2;
/** Seitenverhältnis der Vorlage: der Shader passt sie ein und füllt ihre Höhe mit dem S. */
const FORMAT = 483 / 560;
/** Von kalt nach heiß. Hell bleibt das S grün (nie weiß auf Weiß), dunkel darf die Spitze weiß glühen. */
// 25.12.2026, 18:08 (Stefan: „Lade-Logo auch im neuen Farbton"): das helle Mint des Neustart-Schilds statt Smaragd.
// 26.12.2026, 06:38 (Stefan: „das Logo ist zu grau und nicht das Blau von uns"): Das Zeichen bleibt im Markenblau,
// auch wenn Tasten und Flächen der App das gedeckte Graublau #5d7a98 tragen.
const HELL = ["#3b587c", "#5b7795", "#5d7998", "#5f7c9b", "#f8f6f3"];
const DUNKEL = ["#3b587c", "#5d7998", "#5f7c9b", "#f8f6f3", "#ffffff"];

export default function ShaderLogo({ size = 96, className = "" }: { size?: number; className?: string }) {
  const [bild, setBild] = useState<HTMLImageElement | null>(null);
  const [dunkel, setDunkel] = useState(false);

  useEffect(() => {
    setDunkel(document.documentElement.classList.contains("dark"));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    try {
      if (!document.createElement("canvas").getContext("webgl2")) return;
    } catch {
      return;
    }
    let da = true;
    const img = new Image();
    img.onload = () => { if (da) setBild(img); };
    img.src = VORLAGE;
    return () => { da = false; };
  }, []);

  const w = Math.round(size * 0.7577);
  const fh = Math.round(size * RAND);
  const fw = Math.round(fh * FORMAT);
  const farben = dunkel ? DUNKEL : HELL;

  return (
    <span className={`sl ${bild ? "is-an" : ""} ${className}`} style={{ width: w, height: size }} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="sl-ruhig" src="/brand/stundello-s-grau2.png" alt="" width={w} height={size} draggable={false} />
      {bild && (
        <ShaderMount
          className="sl-glut"
          style={{ width: fw, height: fh, left: Math.round((w - fw) / 2), top: Math.round((size - fh) / 2) }}
          fragmentShader={heatmapFragmentShader}
          mipmaps={["u_image"]}
          speed={1.15}
          uniforms={{
            u_image: bild,
            u_contour: 0.55,
            u_angle: 20,
            u_noise: 0,
            u_innerGlow: 0.62,
            u_outerGlow: dunkel ? 0.34 : 0.07,
            u_colorBack: getShaderColorFromString("#00000000"),
            u_colors: farben.map((c) => getShaderColorFromString(c)),
            u_colorsCount: farben.length,
            u_fit: ShaderFitOptions.contain,
            u_scale: 1 / RAND,
            u_rotation: 0,
            u_offsetX: 0,
            u_offsetY: 0,
            u_originX: 0.5,
            u_originY: 0.5,
            u_worldWidth: 0,
            u_worldHeight: 0,
          }}
        />
      )}
    </span>
  );
}
