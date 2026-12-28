import { getServerT } from "@/lib/i18n/server";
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
    k: "site.vorteile.1",
    img: "/screens/admin-heute.png?v=11",
  },
  {
    k: "site.vorteile.2",
    img: "/screens/heute.png?v=11",
  },
  {
    k: "site.vorteile.3",
    img: "/screens/aufgaben.png?v=11",
  },
];

export default async function SiteVorteile() {
  const { t } = await getServerT();
  return (
    <section id="vorteile" className="scroll-mt-28 py-20 sm:py-32">
      <h2 className="max-w-3xl">{t("site.vorteile.h2")}</h2>
      <div className="mt-14 grid gap-14 md:grid-cols-3 md:gap-8">
        {VORTEILE.map((v) => (
          <article key={v.k}>
            <div className="site-keep overflow-hidden rounded-[28px] bg-fill px-8 pt-8">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={v.img}
                alt={t(`${v.k}.alt`)}
                loading="lazy"
                className="mx-auto aspect-[39/50] w-full max-w-[260px] rounded-t-[26px] object-cover object-top"
              />
            </div>
            <h3 className="mt-6">{t(`${v.k}.title`)}</h3>
            <p className="mt-2 text-soft">{t(`${v.k}.text`)}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
