/**
 * Das eine Erfolgs-Siegel der App (17.12.2026): Scheibe im Markenverlauf geht auf, der Haken zeichnet sich
 * in einem Zug, ein Ring läuft einmal nach außen. Gleich auf iPhone (`SealCheck`) und Android.
 */
export default function SuccessSeal({ size = 72, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`ss ${className}`} style={{ width: size * 1.5, height: size * 1.5 }} aria-hidden>
      <span className="ss-wave" />
      <svg className="ss-svg" width={size * 1.12} height={size * 1.12} viewBox="0 0 100 100">
        <defs><linearGradient id="ss-g" x1="0.1" y1="0.05" x2="0.9" y2="0.95"><stop stopColor="#00145c" /><stop offset=".5" stopColor="#0057d6" /><stop offset="1" stopColor="#00bde8" /></linearGradient></defs>
        <circle className="ss-disc" cx="50" cy="50" r="46" fill="url(#ss-g)" />
        <path className="ss-cline" d="M30 51.500 L44 65.500 L71 37" fill="none" strokeWidth="8.500" strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
      </svg>
    </span>
  );
}
