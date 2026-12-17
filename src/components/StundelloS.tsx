import { useId } from "react";
import { S_PATH, S_VIEWBOX_H } from "@/lib/brand-s";

/**
 * S-Zeichen von Stundello (Stefan, 17.12.2026): ersetzt die Iris als Marke.
 * Zwei Varianten im Wechsel: Farb-Version (Glas) auf hellem Grund, Weiß-Version (flach) auf
 * dem Verlauf und im Dunkeln. `tone="auto"` folgt dem Modus (html.dark), „weiss"/„farbe"/„tinte"
 * erzwingen eine Variante. Die Aven-Punktefigur bleibt als KI-Visual bestehen.
 */
export default function StundelloS({ height = 24, tone = "auto", className = "" }: { height?: number; tone?: "auto" | "weiss" | "farbe" | "tinte"; className?: string }) {
  const id = useId().replace(/:/g, "");
  const w = Math.round((height * 100) / S_VIEWBOX_H);
  const common = { width: w, height, "aria-hidden": true as const, focusable: false as const };
  const farbe = (
    <svg {...common} viewBox={`-2 -2 104 ${S_VIEWBOX_H + 4}`} className="st-s st-s-farbe">
      <defs>
        <clipPath id={`${id}s`}><path d={S_PATH} /></clipPath>
        <radialGradient id={`${id}a`} cx="34%" cy="30%" r="52%"><stop offset="0" stopColor="#241a96" /><stop offset="1" stopColor="#241a96" stopOpacity="0" /></radialGradient>
        <radialGradient id={`${id}b`} cx="66%" cy="66%" r="46%"><stop offset="0" stopColor="#14a6b8" /><stop offset=".55" stopColor="#1f56c4" stopOpacity=".85" /><stop offset="1" stopColor="#2a3bb0" stopOpacity="0" /></radialGradient>
        <radialGradient id={`${id}c`} cx="88%" cy="18%" r="30%"><stop offset="0" stopColor="#f0956a" /><stop offset="1" stopColor="#f0956a" stopOpacity="0" /></radialGradient>
        <radialGradient id={`${id}d`} cx="12%" cy="86%" r="34%"><stop offset="0" stopColor="#f0865a" /><stop offset="1" stopColor="#f0865a" stopOpacity="0" /></radialGradient>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".5" /><stop offset=".45" stopColor="#fff" stopOpacity=".1" /><stop offset="1" stopColor="#fff" stopOpacity=".28" /></linearGradient>
      </defs>
      <g clipPath={`url(#${id}s)`}>
        {["#c3cff0", `url(#${id}a)`, `url(#${id}b)`, `url(#${id}c)`, `url(#${id}d)`, `url(#${id}g)`].map((f, i) => (
          <rect key={i} x="-5" y="-5" width="110" height={S_VIEWBOX_H + 10} fill={f} />
        ))}
      </g>
      <path d={S_PATH} fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="1.4" />
    </svg>
  );
  const flach = (variant: "weiss" | "tinte") => (
    <svg {...common} viewBox={`0 0 100 ${S_VIEWBOX_H}`} className={`st-s st-s-${variant}`}>
      <path d={S_PATH} fill={variant === "weiss" ? "#fff" : "#14214a"} />
    </svg>
  );
  return (
    <span className={`st-mark st-mark-${tone} ${className}`} style={{ height, width: w }} role="img" aria-label="Stundello">
      {tone === "weiss" ? flach("weiss") : tone === "tinte" ? flach("tinte") : tone === "farbe" ? farbe : <>{farbe}{flach("weiss")}</>}
    </span>
  );
}
