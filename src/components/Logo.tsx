import { LOGO_TONES } from "@/lib/logomark";

/**
 * Produkt-Logo (Entscheidung 11. Dez. 2026): Die Blob-Figur ist das
 * Produkt-Logo (dieselbe Form wie die KI-Figur in KiFigur.tsx — ein
 * weicher Blob mit zwei Pill-Augen, sonst nichts). Das frühere S-Band
 * ist abgelöst.
 *
 * Behandlung wie bisher: Standard ist die dezente Tönung
 * (`variant="subtle"`), volle Tinte (`variant="strong"`) nur für Bühnen.
 * `tone`: "dark" = dunkle Tinte für helle Flächen, "light" = hell für
 * dunkle Flächen. `animated` spielt den schnellen Splash-Aufbau
 * (Figur poppt in ~0,5 s ein, kein Text, keine Schleife).
 */
const BLOB_D =
  "M120 30C160 30 198 54 209 90C217 116 214 146 200 170C184 198 152 212 116 211C82 210 50 198 36 172C22 146 24 108 40 78C56 48 84 30 120 30Z";

const ANIM_CSS = `
@keyframes blob-figur-in { 0% { opacity: 0; transform: scale(0.6); } 60% { opacity: 1; transform: scale(1.06); } 100% { opacity: 1; transform: scale(1); } }
.blob-figur-in { transform-box: fill-box; transform-origin: 50% 92%; animation: blob-figur-in 0.5s cubic-bezier(0.22, 1, 0.36, 1) both; }
@media (prefers-reduced-motion: reduce) { .blob-figur-in { animation: none; } }
`;

export default function Logo({
  size = 32,
  tone = "dark",
  variant = "subtle",
  animated = false,
  className = "",
}: {
  size?: number;
  tone?: "dark" | "light";
  variant?: "strong" | "subtle";
  animated?: boolean;
  className?: string;
}) {
  const fill =
    tone === "dark" ? LOGO_TONES[variant].onLight : LOGO_TONES[variant].onDark;
  const eyes = tone === "dark" ? "#FBFAF7" : "#171410";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 240 240"
      role="img"
      aria-label="Schifta"
      className={className}
    >
      {animated && <style>{ANIM_CSS}</style>}
      <g className={animated ? "blob-figur-in" : undefined}>
        <path d={BLOB_D} fill={fill} />
        <rect x="99" y="97" width="20" height="38" rx="10" fill={eyes} />
        <rect x="139" y="97" width="20" height="38" rx="10" fill={eyes} />
      </g>
    </svg>
  );
}
