import { useId } from "react";
import { handRingSegments, logoDots, ringClipPath } from "@/lib/logodots";

/**
 * Schifta-Logo (Nutzer-Vorgabe 9. Dez. 2026, Paket „Handschrift"):
 * ein Kreis, gefüllt mit vielen Punkten — die Linie sieht aus wie
 * von Hand gezogen: feine Stift-Wackler, weich wechselnde
 * Strichstärke, und die Enden des offenen Strichs treffen sich nicht
 * sauber, sondern ziehen leicht aneinander vorbei. Die Linie „atmet"
 * langsam (der Enden-Versatz steckt in der Geometrie und bleibt in
 * jeder Phase bestehen). Die Punkte schweben auf gekrümmten Bahnen
 * und bleiben dabei immer IN der Form — rechnerisch bewiesen (siehe
 * lib/logodots.ts) und per SVG-Clip an der Innenform abgesichert.
 * Ruhig in Fast-Schwarz auf Weiß; `tone="light"` invertiert für
 * dunkle Flächen. `animated={false}` friert Punkte und Linie ein
 * (gleiche Fassung wie App-Icon/Favicon).
 */
const DOTS = logoDots();
const SEGMENTS = handRingSegments(47);
const CLIP_PATH = ringClipPath();

export default function Logo({
  size = 32,
  tone = "dark",
  animated = true,
  className = "",
}: {
  size?: number;
  tone?: "dark" | "light";
  animated?: boolean;
  className?: string;
}) {
  const ink = tone === "dark" ? "#111111" : "#ffffff";
  const rawId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const clipId = `schifta-logo-clip-${rawId}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label="Schifta"
      className={className}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={CLIP_PATH} />
        </clipPath>
      </defs>
      <g className={animated ? "logo-ring" : undefined}>
        {SEGMENTS.map((s, i) => (
          <path
            key={i}
            d={s.d}
            fill="none"
            stroke={ink}
            strokeWidth={s.width}
            strokeLinecap="round"
          />
        ))}
      </g>
      <g clipPath={`url(#${clipId})`}>
        {DOTS.map((d, i) =>
          animated ? (
            <circle
              key={i}
              cx={d.cx}
              cy={d.cy}
              r={d.r}
              fill={ink}
              className="logo-dot"
              style={
                {
                  "--dx": `${d.dx}px`,
                  "--dy": `${d.dy}px`,
                  "--mx": `${d.mx}px`,
                  "--my": `${d.my}px`,
                  animationDuration: `${d.dur}s`,
                  animationDelay: `${d.delay}s`,
                } as React.CSSProperties
              }
            />
          ) : (
            <circle key={i} cx={d.cx} cy={d.cy} r={d.r} fill={ink} />
          ),
        )}
      </g>
    </svg>
  );
}
