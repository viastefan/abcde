"use client";

/**
 * KiFigur — das Gesicht der Schifta-KI (Maskottchen, 11.12.2026).
 *
 * Eigene, bewusst minimalistische Figur im Geist von Stefans Vorlage:
 * ein weicher, praller Blob mit zwei Pill-Augen — sonst nichts.
 * Kein Mund: Ausdruck entsteht nur über Augen und leichte Skalierung.
 * Geometrie (Feinschliff 11.12.2026): Sitzkuppel — ruhige Kuppel oben,
 * leicht abgeflachte Basis, eine Spur Asymmetrie (rechte Flanke einen
 * Hauch voller). Augen optisch kalibriert: 20×38, Mitten bei x=109/149,
 * y-Mitte 116 (knapp über der Körpermitte = wach und freundlich).
 * Bewusst FLACH: Schattierungs-Versuche (Lichtfleck/Sichel) wirkten im
 * Kontaktbogen billig — die Vorlage ist ebenfalls flach.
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
  blau: { koerper: "#2545D3", augen: "#FFFFFF" },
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
          d="M120 30C160 30 198 54 209 90C217 116 214 146 200 170C184 198 152 212 116 211C82 210 50 198 36 172C22 146 24 108 40 78C56 48 84 30 120 30Z"
        />
        <g className="kf-augen">
          <rect className="kf-auge" x="99" y="97" width="20" height="38" rx="10" fill={f.augen} />
          <rect className="kf-auge" x="139" y="97" width="20" height="38" rx="10" fill={f.augen} />
        </g>
      </g>
    </svg>
  );
}
