import Iris from "./Iris";
import { BRAND } from "@/lib/brand";

/**
 * Marke (Stefan, 17.12.2026): das Glas-S und daneben „stundello" klein geschrieben, beides aus seinem
 * Entwurf (scripts/logo, scripts/gen-icons.py). Die Iris (Iris.tsx) gehört allein Aven.
 */
export default function Logo({ size = 32, tone = "dark", className = "" }: { size?: number; tone?: "dark" | "light"; className?: string }) {
  return (
    <span role="img" aria-label={BRAND.name} className={`wordmark ${className}`} style={{ fontSize: Math.round(size * 0.74), color: tone === "light" ? "#fff" : undefined }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/stundello-s.png" alt="" width={219} height={288} draggable={false} />
      <i aria-hidden />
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
