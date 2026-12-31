/**
 * Telefon mit feinem weißem Rand (Stefan, 31.12.2026: „kein schwarzer Rand, nur fein weiß"), ohne Statusleiste und Kamera:
 * das Bild der App sitzt unten an, die obersten gut 100 Bildpunkte fallen durch das Seitenverhältnis weg. Maße in site-head.css (.iph18).
 */
export default function Iphone({ src, className = "", alt = "" }: { src: string; className?: string; alt?: string }) {
  return (
    <span className={`iph18 ${className}`} aria-hidden={alt ? undefined : true}>
      <span className="iph18-glas">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} width={780} height={1688} loading="lazy" decoding="async" draggable={false} />
      </span>
    </span>
  );
}
