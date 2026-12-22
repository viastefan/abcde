/**
 * iPhone-Rahmen (Stefan, 22.12.2026): eigener, gezeichneter Titan-Rahmen mit Dynamic Island und Seitentasten.
 * Darin liegt ein echter Bildschirm der App. Kein fremdes Mockup-Bild.
 */
export default function Iphone({ src, className = "", alt = "" }: { src: string; className?: string; alt?: string }) {
  return (
    <span className={`iph18 ${className}`} aria-hidden={alt ? undefined : true}>
      <i className="iph18-t iph18-t1" /><i className="iph18-t iph18-t2" /><i className="iph18-t iph18-t3" /><i className="iph18-t iph18-t4" />
      <span className="iph18-glas">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} width={780} height={1688} loading="lazy" decoding="async" draggable={false} />
        <i className="iph18-insel" />
      </span>
    </span>
  );
}
