/**
 * Laufende Zeit mit rollenden Ziffern (Stefan, 13.12.2026, 18:48 Uhr:
 * „animiere die Zeit dicker und größer, die Zahlen"): jede Ziffer sitzt
 * in ihrer eigenen Zelle; ändert sie sich, setzt sich die neue von unten
 * ein. Tabellen-Ziffern, damit nichts springt. Bewegung aus bei
 * „Bewegung reduzieren" (styles/desk.css, .tick-*).
 */
export default function TickDigits({ value, className = "" }: { value: string; className?: string }) {
  return (
    <span className={`tick ${className}`} aria-label={value} role="timer">
      {value.split("").map((ch, i) =>
        /\d/.test(ch) ? (
          <span key={i} className="tick-cell" aria-hidden>
            <span key={ch} className="tick-d">{ch}</span>
          </span>
        ) : (
          <span key={i} className="tick-sep" aria-hidden>{ch}</span>
        ),
      )}
    </span>
  );
}
