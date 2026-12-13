/**
 * Objekte und Material (Stefan, 14.12.2026): echte Reinigungs-Fotos aus
 * public/photos (Pexels-Lizenz, Nachweis in public/photos/README.md).
 * Am Handy eine waagerechte Bildleiste zum Wischen, am Desktop ein
 * Raster. Darunter Reinigungsmittel als ruhiges Bild mit dem, was die
 * App damit macht (Material-Bestellungen, Ausgaben). Keine Kicker,
 * keine Linien, keine Taste: dieser Abschnitt zeigt nur.
 */
const OBJEKTE = [
  { src: "/photos/glas-reinigung-1.jpg", name: "Büro und Glas", line: "Bereiche je Etage, Fotos je Fensterfront." },
  { src: "/photos/praxis-raum-1.jpg", name: "Praxis", line: "Hygiene-Checkliste, die der Kunde mitsieht." },
  { src: "/photos/hotel-reinigung-1.jpg", name: "Hotel", line: "Zimmer für Zimmer abgehakt, mit Zeit." },
  { src: "/photos/restaurant-reinigung-1.jpg", name: "Gastro", line: "Nach Ladenschluss, belegt bis zur letzten Fläche." },
  { src: "/photos/sanitaer-detail-1.jpg", name: "Sanitär", line: "Desinfektion mit Foto und Uhrzeit." },
  { src: "/photos/reinigungswagen-1.jpg", name: "Treppenhaus und Flur", line: "Rundgang mit Plan, auch nachts." },
];

export default function SiteObjekte() {
  return (
    <section className="py-20 sm:py-32">
      <h2 className="max-w-3xl">Für jedes Objekt, das ihr reinigt.</h2>
      <p className="mt-4 max-w-2xl text-soft">
        Jedes Objekt hat seine eigenen Bereiche, Zeiten und Nachweise. Schifta kennt sie, bevor die Schicht beginnt.
      </p>

      <ul
        className="site-obj-strip mt-10 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 lg:grid lg:grid-cols-3 lg:gap-4 lg:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Objektarten"
      >
        {OBJEKTE.map((o) => (
          <li key={o.name} className="site-obj relative w-[74vw] max-w-[320px] shrink-0 snap-start overflow-hidden rounded-[28px] lg:w-auto lg:max-w-none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={o.src} alt="" loading="lazy" decoding="async" className="aspect-[4/5] h-full w-full object-cover lg:aspect-[4/3]" />
            <div className="site-obj-shade absolute inset-0" aria-hidden />
            <div className="absolute inset-x-0 bottom-0 p-5">
              <p className="text-[20px] font-bold leading-tight tracking-tight text-white">{o.name}</p>
              <p className="mt-1 text-[15px] font-medium leading-snug text-white/85">{o.line}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-16 grid items-center gap-8 sm:mt-24 md:grid-cols-2 md:gap-14">
        <div className="relative overflow-hidden rounded-[28px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/photos/material-1.jpg" alt="Reinigungsmittel: Sprühflaschen, Schwämme und Handschuhe" loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover" />
        </div>
        <div>
          <h3 className="site-obj-h">Reinigungsmittel geht nie mehr aus.</h3>
          <p className="mt-4 text-soft">
            Wird ein Mittel knapp, meldet das Team es mit einem Tipp in der App. Du siehst die Bestellung sofort, mit Objekt und Menge.
            Den Beleg vom Einkauf fotografierst du, Schifta trägt Betrag und Kategorie ein.
          </p>
          <div className="mt-8 flex gap-3">
            {["/photos/material-2.jpg", "/photos/detail-haende-1.jpg"].map((src) => (
              <div key={src} className="w-1/2 overflow-hidden rounded-[22px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" loading="lazy" decoding="async" className="aspect-square w-full object-cover" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
