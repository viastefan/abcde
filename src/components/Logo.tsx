import { BRAND } from "@/lib/brand";

/**
 * Marke (Stefan, 15.12.2026, 20:08 Uhr): NUR der Schriftzug „Schifta" in der
 * Hausschrift (Manrope, 800). Kein Zeichen daneben, nirgends. Die Iris
 * (Iris.tsx) gehört allein Aven und steht nie für Schifta.
 * App-Icons und Favicon: scripts/gen_wordmark_icons.py, dieselbe Schrift.
 */
export default function Logo({ size = 32, tone = "dark", className = "" }: { size?: number; tone?: "dark" | "light"; className?: string }) {
  return (
<<<<<<< HEAD
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className="shrink-0">
      {irisCircles(green ? "gruen" : light ? "weiss" : "tinte")}
    </svg>
  );
}

/**
 * Ton-in-Ton-Variante (Ladescreen, Stefan, 22:55 Uhr): dieselbe
 * Iris-Geometrie, aber ALLE Punkte in currentColor mit feiner
 * Tiefen-Staffelung über die Deckkraft — KEIN Blau, nur dezent im
 * Hintergrund eingebettet (Farbe kommt vom Elternelement/Text).
 */
export function IrisMarkTon({ size = 32 }: { size?: number }) {
  const N = 140;
  const GA = Math.PI * (3 - Math.sqrt(5));
  const yaw = 0.55;
  const pitch = 0.42;
  const out: React.ReactNode[] = [];
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = GA * i;
    const x = Math.cos(th) * r;
    const z = Math.sin(th) * r;
    const x1 = x * Math.cos(yaw) + z * Math.sin(yaw);
    const z1 = -x * Math.sin(yaw) + z * Math.cos(yaw);
    const y2 = y * Math.cos(pitch) - z1 * Math.sin(pitch);
    const z2 = y * Math.sin(pitch) + z1 * Math.cos(pitch);
    const f = (z2 + 1) / 2;
    out.push(
      <circle
        key={i}
        cx={(50 + x1 * 40).toFixed(1)}
        cy={(50 - y2 * 40).toFixed(1)}
        r={(1.15 + f * 1.25).toFixed(2)}
        fill="currentColor"
        fillOpacity={(size <= 40 ? 0.2 + f * 0.6 : 0.07 + f * 0.2).toFixed(2)}
      />,
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className="shrink-0">
      {out}
    </svg>
  );
}

export default function Logo({
  size = 32,
  tone = "dark",
  variant = "strong",
  animated = false,
  live = false,
  className = "",
}: {
  size?: number;
  tone?: "dark" | "light";
  variant?: "strong" | "subtle";
  animated?: boolean;
  /** Lebendige Iris als ruhige Canvas-Animation statt Standbild
   *  (Website-Header, Stefan 16:41 Uhr; reduced-motion = Standbild
   *  über die Iris-eigene Logik). */
  live?: boolean;
  className?: string;
}) {
  const color =
    tone === "dark"
      ? variant === "subtle"
        ? "var(--color-faint)"
        : "var(--color-ink)"
      : variant === "subtle"
        ? "rgba(255,255,255,0.65)"
        : "#ffffff";
  const fontSize = Math.round(size * 0.62);
  return (
    <span
      role="img"
      aria-label={BRAND.name}
      className={`${animated ? "wortmarke-in " : ""}inline-flex select-none items-center gap-[0.32em] font-bold leading-none tracking-tight ${className}`}
      style={{ fontSize, color }}
    >
      {animated && <style>{ANIM_CSS}</style>}
      {live ? (
        <span className="grid shrink-0 place-items-center" style={{ width: Math.round(fontSize * 1.5), height: Math.round(fontSize * 1.5) }}>
          <Iris state="idle" tone="grau" size={Math.round(fontSize * 1.5)} />
        </span>
      ) : tone === "light" ? (
        <IrisMark size={Math.round(fontSize * 1.5)} light />
      ) : (
        <IrisMark size={Math.round(fontSize * 1.5)} adaptive />
      )}
=======
    <span role="img" aria-label={BRAND.name} className={`wordmark ${className}`} style={{ fontSize: Math.round(size * 0.74), color: tone === "light" ? "#fff" : undefined }}>
>>>>>>> website
      {BRAND.name}
    </span>
  );
}

/**
 * Laden (gleiche Ansage): nur der kleine Schriftzug, ein Lichtband läuft
 * hindurch. Kein Icon, kein Satz; `text` hört nur die Sprachausgabe.
 */
export function WordLoader({ text, size = 20, inline = false, className = "" }: { text?: string; size?: number; inline?: boolean; className?: string }) {
  return (
    <div className={`flex items-center justify-center ${inline ? "py-2" : "py-6"} ${className}`} role="status" aria-live="polite">
      <span aria-hidden className="wordmark word-load" style={{ fontSize: size }}>{BRAND.name}</span>
      <span className="sr-only">{text || BRAND.name}</span>
    </div>
  );
}
