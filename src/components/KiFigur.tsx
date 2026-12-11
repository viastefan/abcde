"use client";

/**
 * KiFigur — das Gesicht der Schifta-KI (Maskottchen, 11.12.2026).
 *
 * Eigene, bewusst minimalistische Figur im Geist von Stefans Vorlage:
 * ein weicher, praller Blob mit zwei Pill-Augen — sonst nichts.
 * Kein Mund: Ausdruck entsteht nur über Augen und leichte Skalierung.
 *
 * Zustände:
 *  - „ruhig"    — langsames Atmen (Skalierung ~1,02), Blinzeln alle ~4,8 s
 *  - „sprechen" — sanfter, etwas schnellerer Puls, als würde sie reden
 *  - „denken"   — die Augen wandern langsam hin und her
 * Das Blinzeln läuft in allen Zuständen mit. prefers-reduced-motion
 * schaltet alles ab. Die Keyframes sind in dieser Komponente gekapselt
 * (Präfix kf-), damit keine fremde CSS-Datei angefasst werden muss.
 * Als reine Bilddatei liegen dieselben Formen in public/brand/
 * (ki-figur-tinte.svg / ki-figur-weiss.svg / ki-figur-blau.svg).
 */

export type KiFigurVariante = "tinte" | "weiss" | "blau";
export type KiFigurZustand = "ruhig" | "sprechen" | "denken";

const FARBEN: Record<KiFigurVariante, { koerper: string; augen: string }> = {
  tinte: { koerper: "#171A17", augen: "#FBFAF7" },
  weiss: { koerper: "#FFFFFF", augen: "#171A17" },
  blau: { koerper: "#2563EB", augen: "#FFFFFF" },
};

const KF_CSS = `
.kf-body{transform-box:fill-box;transform-origin:50% 92%;animation:kf-atmen 3.8s ease-in-out infinite}
.kf-auge{transform-box:fill-box;transform-origin:center;animation:kf-blinzeln 4.8s ease-in-out infinite}
.kf-zustand-sprechen .kf-body{animation:kf-sprechen 0.95s ease-in-out infinite}
.kf-zustand-denken .kf-augen{animation:kf-wandern 2.9s ease-in-out infinite}
@keyframes kf-atmen{0%,100%{transform:scale(1,1)}50%{transform:scale(1.008,1.022)}}
@keyframes kf-sprechen{0%,100%{transform:scale(1,1)}50%{transform:scale(1.012,1.03)}}
@keyframes kf-blinzeln{0%,91%,100%{transform:scaleY(1)}94.5%{transform:scaleY(0.08)}97%{transform:scaleY(1)}}
@keyframes kf-wandern{0%,100%{transform:translateX(-3.5px)}50%{transform:translateX(3.5px)}}
@media (prefers-reduced-motion: reduce){.kf-body,.kf-auge,.kf-augen{animation:none}}
`;

export default function KiFigur({
  variante = "blau",
  zustand = "ruhig",
  className = "",
  style,
}: {
  variante?: KiFigurVariante;
  zustand?: KiFigurZustand;
  className?: string;
  style?: React.CSSProperties;
}) {
  const f = FARBEN[variante];
  return (
    <svg
      viewBox="0 0 240 240"
      role="img"
      aria-label="Schifta KI"
      className={`kf-zustand-${zustand} ${className}`}
      style={style}
    >
      <style>{KF_CSS}</style>
      <g className="kf-body">
        <path
          fill={f.koerper}
          d="M120 38C168 36 214 74 216 122C218 168 188 208 142 214C112 218 66 216 44 190C24 166 20 128 34 94C48 60 80 40 120 38Z"
        />
        <g className="kf-augen">
          <rect className="kf-auge" x="102" y="100" width="18" height="34" rx="9" fill={f.augen} />
          <rect className="kf-auge" x="140" y="100" width="18" height="34" rx="9" fill={f.augen} />
        </g>
      </g>
    </svg>
  );
}
