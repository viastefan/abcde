"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n/client";

/**
 * „Für Ihre Branche gemacht" (Stefan, 30.12.2026): ein großer Kasten Gebäudereinigung und drei kleine, jeder für sich.
 * Fotos aus public/photos; der Ausschnitt (`pos`) hält die Köpfe im Bild. Regeln in styles/site-ganz.css (.sg-br).
 */
const KLEIN = [
  { k: "glas", bild: "glas-reinigung-1", pos: "72% 40%", href: "/reinigung" },
  { k: "praxis", bild: "praxis-raum-1", pos: "50% 50%", href: "/berufe" },
  { k: "hotel", bild: "hotel-reinigung-1", pos: "50% 30%", href: "/berufe" },
] as const;

export default function SiteBranche() {
  const { t } = useT();
  return (
    <section className="sg-br" aria-labelledby="sg-br-h">
      <h2 id="sg-br-h">{t("site.br.h")}</h2>
      <div className="sg-br-raster">
        <article className="sg-br-kasten sg-br-gross">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/photos/team-einsatz-1.jpg" alt="" loading="lazy" style={{ objectPosition: "50% 45%" }} />
          <div className="sg-br-fuss">
            <div>
              <h3>{t("site.br.g.h")}</h3>
              <p>{t("site.br.g.p")}</p>
            </div>
            <Link prefetch={false} href="/gebaeudereinigung" className="site-btn sg-br-taste" aria-label={`${t("site.br.g.h")}: ${t("site.br.g.a")}`}>{t("site.br.g.a")}</Link>
          </div>
        </article>
        {KLEIN.map((x) => (
          <Link prefetch={false} key={x.k} href={x.href} className="sg-br-kasten sg-br-klein">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/photos/m/${x.bild}.webp`} alt="" loading="lazy" style={{ objectPosition: x.pos }} />
            <span>
              <h3>{t(`site.br.${x.k}.h`)}</h3>
              <p>{t(`site.br.${x.k}.p`)}</p>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
