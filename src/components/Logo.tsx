import Loader from "./Loader";
import { useId } from "react";
import { BRAND } from "@/lib/brand";
import { S_H, S_PARTS, S_PATH, S_SPINE, S_W, WORT_H, WORT_PATH, WORT_W } from "@/lib/brand-s";

/** Das S allein, einfarbig in Schriftfarbe. */
export const SFlach = () => <svg className="s-flach" viewBox={`0 0 ${S_W} ${S_H}`} aria-hidden focusable="false"><path d={S_PATH} fill="currentColor" /></svg>;

/**
 * Marke (Stefan, 17.12.2026): das blaue S und daneben „stundello" klein geschrieben, beides aus seinem
 * Entwurf (scripts/logo, scripts/gen-icons.py). Die Iris (Iris.tsx) gehört allein Nello. Auf dunklem Grund ist das S flach weiß.
 */
export default function Logo({ size = 32, tone = "dark", flach = false, className = "" }: { size?: number; tone?: "dark" | "light"; /** S flach in Schriftfarbe statt mit Verlauf (/neu; Stefan, 30.12.2026). */ flach?: boolean; className?: string }) {
  return (
    <span role="img" aria-label={BRAND.name} className={`wordmark ${className}`} style={{ fontSize: Math.round(size * 0.74), color: tone === "light" ? "#fff" : undefined }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {flach ? <SFlach /> : <img src="/brand/stundello-s-stahl.png?v=8" alt="" width={219} height={288} draggable={false} />}
      {/* Wortmarke als Inline-SVG (currentColor): die fruehere CSS-Maske auf dem
          <i> fiel in manchen Browsern aus — dann blieb ein solides schwarzes
          Rechteck in Wortmarken-Groesse stehen (Befund 21.12.2026). */}
      {/* overflow: die Rundungen von s, u, e, o reichen knapp unter die Grundlinie und waren sonst abgeschnitten (30.12.2026). */}
      <svg className="wort" style={{ overflow: "visible" }} viewBox={`0 0 ${WORT_W} ${WORT_H}`} aria-hidden focusable="false">
        <path d={WORT_PATH} fill="currentColor" />
      </svg>
    </span>
  );
}

/**
 * Laden (Stefan, 17.12.2026, 19:37 Uhr, ersetzt das Malen): das S steht ruhig da, ohne Zeichnen und ohne Bewegung. Auf jedem Gerät gleich. Die Iris steht nur noch für Nello.
 */
export function LogoLoader({ size = 48, once = false, className = "" }: { size?: number; once?: boolean; className?: string }) {
  const id = useId().replace(/:/g, "");
  const all = { x: -60, y: -60, width: 960, height: 1160 };
  return (
    <svg className={`ll ${once ? "is-once" : ""} ${className}`} width={Math.round(size * 0.78)} height={size} viewBox="-12 -12 782 1024" aria-hidden focusable="false">
      <defs>
        {S_PARTS.map(([, area], i) => <clipPath key={i} id={`${id}c${i}`}><path d={area} /></clipPath>)}
        <clipPath id={`${id}s`}><path d={S_PATH} /></clipPath>
        <mask id={`${id}m`} maskUnits="userSpaceOnUse" {...all}>
          {S_PARTS.map(([from], i) => (
            <g key={i} clipPath={`url(#${id}c${i})`}>
              <path d={S_SPINE} className="ll-zug" pathLength={1} style={{ "--ab": from } as React.CSSProperties} />
            </g>
          ))}
        </mask>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="1" y2="0.35"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".7" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      </defs>
      <g>
        <image href="/brand/stundello-s-stahl.png?v=8" width={S_W} height={S_H} preserveAspectRatio="none" className="ll-farbe" />
        <path d={S_PATH} fill="#fff" className="ll-weiss" />
      </g>
    </svg>
  );
}

/** Ladeanzeige in einer Fläche: überall derselbe Kreis mit Wort (Loader.tsx). Das Logo lädt nie. */
export function WordLoader({ text, size = 20, inline = false, geduld = false, again, className = "" }: { text?: string; size?: number; inline?: boolean; geduld?: boolean; again?: () => void; className?: string }) {
  return <Loader text={text} size={Math.max(18, Math.min(26, Math.round(size * 1.1)))} inline={inline} geduld={geduld} again={again} className={`${inline ? "" : "py-6"} ${className}`} />;
}
