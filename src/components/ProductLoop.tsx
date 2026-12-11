/**
 * Kleiner Produkt-Loop wie bei Apple (Vergleichs-Seite): stumm,
 * Autoplay, Endlos-Schleife, ruhiger Zoom auf dem echten Screen —
 * im schlichten Geräte-Rahmen, ohne Ton und ohne Steuer-Elemente.
 */
export default function ProductLoop() {
  return (
    <figure className="mx-auto w-full max-w-[290px]">
      <div className="overflow-hidden rounded-[40px] bg-inkfix p-[9px] shadow-2xl ring-1 ring-line">
        <video
          className="aspect-[9/19] w-full rounded-[32px] object-cover"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster="/media/loop/poster.jpg"
          aria-label="Schifta-App in Bewegung: Heute-Ansicht mit laufender Schicht"
        >
          <source src="/media/loop/loop.webm" type="video/webm" />
          <source src="/media/loop/loop.mp4" type="video/mp4" />
        </video>
      </div>
      <figcaption className="mt-3 text-center text-[13px] font-semibold text-soft">
        Die echte App — Heute-Ansicht mit Hero-Aufgabe.
      </figcaption>
    </figure>
  );
}
