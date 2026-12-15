/* eslint-disable @next/next/no-img-element */
/**
 * Geräte-Mockups der Website (Stefan, 15.12.2026: „Mockups, keine Videos“):
 * echte Aufnahmen der App im ruhigen Rahmen. Kein Play-Knopf, keine Clips.
 * Bilder liegen in public/media/mockups (webp).
 */
export function MockPhone({ src, alt = "", className = "", eager = false }: { src: string; alt?: string; className?: string; eager?: boolean }) {
  return (
    <div className={`mock-phone ${className}`}>
      <div className="mock-screen">
        <div className="mock-bar" aria-hidden>
          <b>9:41</b>
          <i />
          <svg width="46" height="13" viewBox="0 0 46 13" fill="currentColor"><rect x="0" y="8" width="3" height="5" rx="1" /><rect x="4.5" y="5.5" width="3" height="7.5" rx="1" /><rect x="9" y="3" width="3" height="10" rx="1" /><rect x="13.5" y=".5" width="3" height="12.5" rx="1" /><rect x="22.6" y="1.1" width="20" height="10.8" rx="3.4" fill="none" stroke="currentColor" strokeOpacity=".4" strokeWidth="1.1" /><rect x="24.3" y="2.8" width="16.6" height="7.4" rx="2" /><rect x="43.8" y="4.7" width="1.5" height="3.6" rx=".7" opacity=".5" /></svg>
        </div>
        <img src={src} alt={alt} width={1000} height={2164} loading={eager ? "eager" : "lazy"} decoding="async" />
      </div>
    </div>
  );
}

/** Fenster der Desktop-App. */
export function MockMac({ src, alt = "", className = "", eager = false }: { src: string; alt?: string; className?: string; eager?: boolean }) {
  return (
    <div className={`mock-mac ${className}`}>
      <div className="mock-mac-bar" aria-hidden><i /><i /><i /></div>
      <img src={src} alt={alt} width={2000} height={1250} loading={eager ? "eager" : "lazy"} decoding="async" />
    </div>
  );
}
