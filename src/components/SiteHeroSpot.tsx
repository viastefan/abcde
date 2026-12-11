/**
 * Hero-Werbespot der Website (Stefan, 11.12.2026). Namens-Entscheid:
 * Der Produktname bleibt „Schifta" (der Zwischenname „Cleum" wurde
 * gehalten) — die Blob-Figur ist die Marke.
 *
 * Prinzip wie im ersten Hero-Bereich von forma-si.de: Das Zeichen
 * setzt sich beim Laden bewegt zusammen, dann steht es still.
 * Hier: Der Blob-Körper landet mit weichem Squash (er „springt"
 * in seine Form), die zwei Pill-Augen poppen nacheinander auf,
 * ein einziges Blinzeln schließt den Aufbau ab — danach Ruhe.
 * Darunter läuft der Schriftzug „Schifta" Buchstabe für Buchstabe
 * aus Masken ein (Inter Tight, die Website-Schrift).
 *
 * Geometrie = die kanonische Figur aus src/components/KiFigur.tsx
 * bzw. public/brand/ki-figur-*.svg (gleiche Pfade, Variante
 * „Tinte auf Hell": Körper #171A17, Augen #FBFAF7). Rein CSS/SVG,
 * kein JavaScript; die Keyframes liegen im Site-Scope in
 * globals.css. prefers-reduced-motion → alles steht sofort still.
 * Abgleich offen: Stefans Anhang (05:09 Uhr) zeigt die Figur etwas
 * kantiger/zugespitzter mit höher sitzenden Augen — sobald das
 * finale Marken-Paket vorliegt, Geometrie hier angleichen.
 */
const BLOB_D =
  "M120 38C168 36 214 74 216 122C218 168 188 208 142 214C112 218 66 216 44 190C24 166 20 128 34 94C48 60 80 40 120 38Z";
const INK = "#171A17";
const EYE = "#FBFAF7";
const NAME = "Schifta";

export default function SiteHeroSpot() {
  return (
    <div className="hero-spot" role="img" aria-label="Schifta">
      <svg className="hero-spot__blob" viewBox="0 0 240 240" aria-hidden focusable="false">
        <g className="hero-spot__body">
          <path d={BLOB_D} fill={INK} />
          <rect className="hero-spot__eye hero-spot__eye--l" x="102" y="100" width="18" height="34" rx="9" fill={EYE} />
          <rect className="hero-spot__eye hero-spot__eye--r" x="140" y="100" width="18" height="34" rx="9" fill={EYE} />
        </g>
      </svg>
      <p className="hero-spot__name" aria-hidden>
        {Array.from(NAME).map((ch, i) => (
          <span key={i} className="hero-spot__mask">
            <span className="hero-spot__ch" style={{ animationDelay: `${1.05 + i * 0.055}s` }}>
              {ch}
            </span>
          </span>
        ))}
      </p>
    </div>
  );
}
