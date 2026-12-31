import type { CSSProperties } from "react";
import { getServerT } from "@/lib/i18n/server";
import NelloSeide from "./NelloSeide";
import s from "./orbit.module.css";

/**
 * „Eigene KI? Optional.": Nellos Orbit selbst (NelloSeide), groß in der Mitte, die Zeichen der KI-Dienste kreisen darum, vorn vorbei und hinten herum.
 * Vorher lag hier eine eigene flache Scheibe (Stefan, 31.12.2026: „sieht matschig aus, nicht geil wie Nello-Orbit"). Die Bahn ist reines CSS: waagrecht und senkrecht je eine Sinusbewegung, um ein Viertel versetzt.
 */
const KI = [["/connectors/claude-glyph.png", "Claude"], ["/connectors/chatgpt.svg", "ChatGPT"], ["/connectors/gemini.svg", "Gemini"], ["/connectors/meta.svg", "Muse"]];
/** Wer gerade vorn steht, antwortet: das Schild unten wechselt genau dann, wenn ein Zeichen vorn vorbeizieht. */
const VON = { de: "Antwort von", en: "Answer from", ru: "Отвечает", pl: "Odpowiada" } as Record<string, string>;
export default async function KiOrbit() {
  const { lang } = await getServerT();
  return (
    <div className={s.orbit}>
      <span className={s.seide}><NelloSeide size={236} /></span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {KI.map(([src], i) => <span key={src} className={s.bahn} style={{ "--i": i } as CSSProperties}><i><img src={src} alt="" data-weiss={src.includes("chatgpt") || undefined} width={28} height={28} draggable={false} /></i></span>)}
      <p className={s.wer}>{KI.map(([src, name], i) => <span key={src} style={{ "--i": i } as CSSProperties}>{VON[lang] ?? VON.de} <b>{name}</b></span>)}</p>
    </div>
  );
}
