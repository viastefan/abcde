/**
 * Vorteile (Website-Umbau 13.12.2026): drei Merkmale, die im Produkt
 * wirklich gebaut sind — je ein echter App-Screen, ein Satz. Keine Taste.
 *  - KI inklusive: KI-Feld in jeder Ansicht (lib/tarif.ts, Ultra/Plus)
 *  - Standort nur am Schichtstart (lib/docs.ts „Standort & Objekte")
 *  - Prüfsummen-Kette im Protokoll (lib/protocol.ts) — macht Änderungen
 *    nachweisbar, verhindert sie nicht; so steht es auch hier.
 */
const VORTEILE = [
  {
    title: "Die KI ist im Preis.",
    text: "Einen Satz schreiben, die KI legt Einsatz, Aufgabe oder Nachricht an. Du bestätigst. Kein Aufpreis.",
    img: "/screens/admin-heute.png",
    alt: "Startseite für Inhaber mit dem KI-Feld unten",
  },
  {
    title: "Standort nur beim Start.",
    text: "Beim Schichtstart prüft Schifta, ob jemand am Objekt ist. Danach wird nichts verfolgt.",
    img: "/screens/heute.png",
    alt: "Startseite einer Mitarbeiterin mit dem nächsten Einsatz",
  },
  {
    title: "Jede Kontrolle belegt.",
    text: "Bereiche abhaken, Foto dazu. Jeder Eintrag ist verkettet, eine spätere Änderung fällt auf.",
    img: "/screens/aufgaben.png",
    alt: "Aufgaben mit Bereichen und Fortschritt",
  },
];

export default function SiteVorteile() {
  return (
    <section id="vorteile" className="scroll-mt-28 py-20 sm:py-32">
      <h2 className="max-w-3xl">Was anderswo extra kostet, ist hier dabei.</h2>
      <div className="mt-14 grid gap-14 md:grid-cols-3 md:gap-8">
        {VORTEILE.map((v) => (
          <article key={v.title}>
            <div className="site-keep overflow-hidden rounded-[28px] bg-fill px-8 pt-8">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={v.img}
                alt={v.alt}
                loading="lazy"
                className="mx-auto aspect-[39/50] w-full max-w-[260px] rounded-t-[26px] object-cover object-top"
              />
            </div>
            <h3 className="mt-6">{v.title}</h3>
            <p className="mt-2 text-soft">{v.text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
