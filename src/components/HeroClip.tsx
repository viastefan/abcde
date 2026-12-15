import { MockMac, MockPhone } from "./site/Mockup";

/**
 * Bühne im Hero: die App am Mac und am Handy als Mockup auf Sand.
 * Ersetzt das Erklärvideo (Stefan, 15.12.2026: „keine Videos“).
 */
export default function HeroClip({ className = "", alt = "" }: { className?: string; alt?: string }) {
  return (
    <div className={`dp-stage hero-stage flaeche site-keep ${className}`}>
      <MockMac className="dp-mac" src="/media/mockups/hero-mac.webp" alt={alt} eager />
      <MockPhone className="dp-phone" src="/media/mockups/schicht.webp" eager />
    </div>
  );
}
