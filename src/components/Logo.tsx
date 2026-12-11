import { BRAND } from "@/lib/brand";

/**
 * Produkt-Logo (Entscheidung Stefan, 11. Dez. 2026, 13:56 Uhr):
 * NUR DIE WORTMARKE — der Schriftzug „Schifta" in Inter Tight,
 * sonst nichts. Das Blob-Zeichen ist als Logo überall abgelöst;
 * die Blob-Figur lebt nur noch als KI-Begleiter in der App
 * (KiFigur.tsx), nicht mehr als Logo.
 *
 * `size` steuert die Schriftgröße (Schriftgröße ≈ size × 0.62 —
 * die Aufrufer übergeben weiter die bisherigen Zeichen-Größen).
 * `tone`: "dark" = Tinte auf hell, "light" = Weiß auf dunkel.
 * `variant="subtle"` = leisere Tönung (Lade-Screen).
 * `animated` spielt ein ruhiges Einblenden (Lade-Screen).
 */
const ANIM_CSS = `
@keyframes wortmarke-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
.wortmarke-in { animation: wortmarke-in 0.55s cubic-bezier(0.22, 1, 0.36, 1) both; }
@media (prefers-reduced-motion: reduce) { .wortmarke-in { animation: none; } }
`;

export default function Logo({
  size = 32,
  tone = "dark",
  variant = "strong",
  animated = false,
  className = "",
}: {
  size?: number;
  tone?: "dark" | "light";
  variant?: "strong" | "subtle";
  animated?: boolean;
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
  return (
    <span
      role="img"
      aria-label={BRAND.name}
      className={`${animated ? "wortmarke-in " : ""}inline-block select-none font-bold leading-none tracking-tight ${className}`}
      style={{ fontSize: Math.round(size * 0.62), color }}
    >
      {animated && <style>{ANIM_CSS}</style>}
      {BRAND.name}
    </span>
  );
}
