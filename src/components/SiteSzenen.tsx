"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n/client";
import { MockPhone } from "./site/Mockup";

/**
 * Szenen: je Abschnitt ein großer Satz und ein Mockup aus der echten App
 * (Stefan, 15.12.2026: Mockups statt Videos, alle auf demselben dezenten
 * Sand). Bilder: public/media/mockups.
 */
const SZENEN = [
  { id: "schicht", doc: "schicht-starten" },
  { id: "aufgaben", doc: "aufgaben-rundgaenge" },
  { id: "material", doc: "" },
  { id: "live", doc: "standort" },
  { id: "zettel", doc: "stundenzettel" },
] as const;

export default function SiteSzenen() {
  const { t } = useT();
  return (
    <div id="funktionen" className="scroll-mt-28">
      {SZENEN.map((s, i) => (
        <section
          key={s.id}
          className={`szene grid items-center gap-10 py-16 sm:py-24 md:gap-14 lg:gap-20 ${i % 2 ? "md:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] md:[&>*:first-child]:order-2" : "md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"}`}
        >
          <div className="szene-copy">
            <h2 className="szene-h2">
              {t(`site.szene.${s.id}`)} <span className="lead-soft">{t(`site.szene.${s.id}.p`)}</span>
            </h2>
            {s.doc && (
              <Link href={`/docs/${s.doc}`} className="site-arrow-link">
                {t("site.szene.more")}
                <span aria-hidden>→</span>
              </Link>
            )}
          </div>
          <div className="szene-stage flaeche relative mx-auto w-full max-w-[480px] rounded-[44px]">
            <MockPhone src={`/media/mockups/${s.id}.webp`} alt={t(`site.szene.${s.id}`)} />
          </div>
        </section>
      ))}
    </div>
  );
}
