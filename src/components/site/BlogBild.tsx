import Image from "next/image";

/**
 * Bild eines Beitrags (Stefan, 23.12.2026): App-Ansichten (/screens/…) sind Handy-Aufnahmen und werden nie mehr
 * aufgeblasen und beschnitten, sondern stehen als kleines Handy auf einer ruhigen Fläche. Fotos füllen den Rahmen.
 */
export default function BlogBild({ src, gross = false }: { src: string; gross?: boolean }) {
  const app = src.startsWith("/screens/") || src.endsWith("-h.jpg") || src.startsWith("/media/mockups/ki");
  return (
    <span className={`bgb ${app ? "is-app" : "is-foto"}${gross ? " is-gross" : ""}`} aria-hidden>
      {app && <i className="bgb-raster" />}
      <Image src={src} alt="" width={app ? 390 : 960} height={app ? 844 : 640} sizes={app ? "260px" : gross ? "(max-width: 760px) 100vw, 960px" : "(max-width: 760px) 120px, 360px"} priority={gross} />
    </span>
  );
}
