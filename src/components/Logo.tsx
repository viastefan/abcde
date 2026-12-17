import Iris from "./Iris";
import { BRAND } from "@/lib/brand";

/**
 * Marke (Stefan, 17.12.2026): Schriftzug immer klein „stundello", leicht abgerundete Sans, enge
 * Laufweite. Das S-Zeichen (StundelloS.tsx) steht je nach Stelle daneben; die Iris (Iris.tsx)
 * gehört allein Aven und steht nie für Stundello.
 * App-Icons und Favicon: scripts/gen-aven.py (Punkte-Iris), dieselbe Schrift.
 */
export default function Logo({ size = 32, tone = "dark", className = "" }: { size?: number; tone?: "dark" | "light"; className?: string }) {
  return (
    <span role="img" aria-label={BRAND.name} className={`wordmark ${className}`} style={{ fontSize: Math.round(size * 0.74), color: tone === "light" ? "#fff" : undefined }}>
      {BRAND.name.toLowerCase()}
    </span>
  );
}

/**
 * Laden (23:14 Uhr): eine flache, ruhige Welle läuft durch die Buchstaben,
 * immer in Schriftfarbe, nie orange. Wie beim Start der iPhone-App.
 * Kein Icon, kein Satz; `text` hört nur die Sprachausgabe.
 */
export function WordLoader({ text, size = 20, inline = false, className = "" }: { text?: string; size?: number; inline?: boolean; className?: string }) {
  return (
    <div className={`flex items-center justify-center ${inline ? "py-2" : "py-6"} ${className}`} role="status" aria-live="polite">
      <span aria-hidden><Iris size={Math.round(size * 2.2)} flow /></span>
      <span className="sr-only">{text || BRAND.name}</span>
    </div>
  );
}
