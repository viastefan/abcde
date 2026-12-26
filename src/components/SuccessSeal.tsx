/**
 * Das eine Erfolgs-Zeichen der App (21:44 Uhr, 17.12.2026): nur der Haken im Markenverlauf, kein Kreis, keine Welle.
 * Er zeichnet sich in einem weichen Zug. Gleich auf iPhone (`SealCheck`) und Android.
 */
export default function SuccessSeal({ size = 72, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`ss ${className}`} style={{ width: size * 1.5, height: size * 1.5 }} aria-hidden>
      <svg className="ss-svg" width={size * 1.1} height={size * 0.85} viewBox="0 0 100 78" overflow="visible">
        <defs><linearGradient id="ss-g" gradientUnits="userSpaceOnUse" x1="6" y1="6" x2="94" y2="72"><stop stopColor="#2b405a" /><stop offset=".5" stopColor="#3b4e61" /><stop offset="1" stopColor="#5d7a98" /></linearGradient></defs>
        <path className="ss-cline" d="M9 43 C18 50 27 60 36 70 C52 46 70 26 92 8" fill="none" stroke="url(#ss-g)" strokeWidth="9.5" strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
      </svg>
    </span>
  );
}
