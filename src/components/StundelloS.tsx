import { S_H, S_PATH, S_W } from "@/lib/brand-s";

/**
 * S-Zeichen von Stundello (Stefan, 17.12.2026): ersetzt die Iris als Marke.
 * Zwei Varianten im Wechsel: Farb-Version (Glas) auf hellem Grund, Weiß-Version (flach) auf
 * dem Verlauf und im Dunkeln. `tone="auto"` folgt dem Modus (html.dark), „weiss"/„farbe"/„tinte"
 * erzwingen eine Variante. Die Nello-Punktefigur bleibt als KI-Visual bestehen.
 */
export default function StundelloS({ height = 24, tone = "auto", className = "" }: { height?: number; tone?: "auto" | "weiss" | "farbe" | "tinte"; className?: string }) {
  const w = Math.round((height * S_W) / S_H);
  const common = { width: w, height, "aria-hidden": true as const, focusable: false as const };
  // Das blaue S aus Stefans Entwurf.
  // eslint-disable-next-line @next/next/no-img-element
  const farbe = <img src="/brand/stundello-s-stahl.png?v=6" alt="" aria-hidden draggable={false} className="st-s st-s-farbe" style={{ height, width: "auto" }} />;
  const flach = (variant: "weiss" | "tinte") => (
    <svg {...common} viewBox={`0 0 ${S_W} ${S_H}`} className={`st-s st-s-${variant}`}>
      <path d={S_PATH} fill={variant === "weiss" ? "#fff" : "#171819"} />
    </svg>
  );
  return (
    <span className={`st-mark st-mark-${tone} ${className}`} style={{ height, width: w }} role="img" aria-label="Stundello">
      {tone === "weiss" ? flach("weiss") : tone === "tinte" ? flach("tinte") : tone === "farbe" ? farbe : <>{farbe}{flach("weiss")}</>}
    </span>
  );
}
