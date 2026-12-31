import type { CSSProperties } from "react";
import NelloSeide from "./NelloSeide";
import s from "./orbit.module.css";

/**
 * „Eigene KI? Optional.": Nellos Orbit selbst (NelloSeide), groß in der Mitte, die Zeichen der KI-Dienste kreisen darum, vorn vorbei und hinten herum.
 * Vorher lag hier eine eigene flache Scheibe (Stefan, 31.12.2026: „sieht matschig aus, nicht geil wie Nello-Orbit"). Die Bahn ist reines CSS: waagrecht und senkrecht je eine Sinusbewegung, um ein Viertel versetzt.
 */
const KI = ["/connectors/claude-glyph.png", "/connectors/chatgpt.svg", "/connectors/gemini.svg", "/connectors/meta.svg"];
export default function KiOrbit() {
  return (
    <div className={s.orbit}>
      <span className={s.seide}><NelloSeide size={236} /></span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {KI.map((src, i) => <span key={src} className={s.bahn} style={{ "--i": i } as CSSProperties}><i><img src={src} alt="" data-weiss={src.includes("chatgpt") || undefined} width={28} height={28} draggable={false} /></i></span>)}
    </div>
  );
}
