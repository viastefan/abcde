import { BRAND } from "@/lib/brand";

/**
 * Marke (Stefan, 15.12.2026, 20:08 Uhr): NUR der Schriftzug „Schifta" in der
 * Hausschrift (Manrope, 800). Kein Zeichen daneben, nirgends. Die Iris
 * (Iris.tsx) gehört allein Aven und steht nie für Schifta.
 * App-Icons und Favicon: scripts/gen_wordmark_icons.py, dieselbe Schrift.
 */
export default function Logo({ size = 32, tone = "dark", className = "" }: { size?: number; tone?: "dark" | "light"; className?: string }) {
  return (
    <span role="img" aria-label={BRAND.name} className={`wordmark ${className}`} style={{ fontSize: Math.round(size * 0.74), color: tone === "light" ? "#fff" : undefined }}>
      {BRAND.name}
    </span>
  );
}

/**
 * Laden (21:16 Uhr): die Buchstaben springen der Reihe nach kurz hoch und
 * werden dabei orange, dann Pause. Wie beim Start der iPhone-App.
 * Kein Icon, kein Satz; `text` hört nur die Sprachausgabe.
 */
export function WordLoader({ text, size = 20, inline = false, className = "" }: { text?: string; size?: number; inline?: boolean; className?: string }) {
  return (
    <div className={`flex items-center justify-center ${inline ? "py-2" : "py-6"} ${className}`} role="status" aria-live="polite">
      <span aria-hidden className="wordmark word-load" style={{ fontSize: size }}>
        {[...BRAND.name].map((c, i) => <i key={i} style={{ animationDelay: `${i * 55}ms` }}>{c}</i>)}
      </span>
      <span className="sr-only">{text || BRAND.name}</span>
    </div>
  );
}
