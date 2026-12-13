/**
 * Erfolgs-Siegel (Stefan, 13.12.2026): ersetzt das Punkt-Wort
 * („Läuft", „Fertig" …) bei Abschlüssen. Eine volle Scheibe in der
 * Primärfarbe federt ein, der Haken zeichnet sich, ein weicher
 * Lichtring läuft einmal nach außen. Kein Grün, kein Text-Gag.
 */
export default function SuccessSeal({ size = 72, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`seal2 relative inline-grid place-items-center ${className}`} style={{ width: size, height: size }} aria-hidden>
      <span className="seal2-halo absolute inset-0 rounded-full bg-primary" />
      <span className="seal2-disc absolute inset-0 rounded-full bg-primary" />
      <svg className="relative" width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="none">
        <path d="M5 12.5 10 17.5 19 7.5" stroke="var(--color-paper)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" className="seal2-check" />
      </svg>
    </span>
  );
}
