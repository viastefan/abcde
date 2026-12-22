/**
 * iPhone im Rahmen (Stefan, 22.12.2026): Stefans eigenes Mockup-Bild als freigestellter Rahmen
 * (public/media/handy/iphone-rahmen.webp), darunter liegt der Bildschirm der App. Die Maße des
 * Bildschirm-Ausschnitts stehen in site-head.css (.iph18-glas) und stammen aus dem Rahmenbild.
 */
export default function Iphone({ src, className = "", alt = "" }: { src: string; className?: string; alt?: string }) {
  return (
    <span className={`iph18 ${className}`} aria-hidden={alt ? undefined : true}>
      <span className="iph18-glas">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} width={780} height={1688} loading="lazy" decoding="async" draggable={false} />
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="iph18-rahmen" src="/media/handy/iphone-rahmen.webp" alt="" width={619} height={1293} loading="lazy" decoding="async" draggable={false} />
    </span>
  );
}
