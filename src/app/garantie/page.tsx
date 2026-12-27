import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { CtaBand, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import WunschGarantie, { HakenKlein } from "@/components/site/WunschGarantie";
import { SbnFragen, SbnMehr, faqLd } from "@/components/site/SeitenTeile";
import { GARANTIE_TEXT } from "@/lib/garantie-text";
import { getServerT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getServerT();
  const x = GARANTIE_TEXT[lang] ?? GARANTIE_TEXT.de;
  return { title: `${x.name} | ${BRAND.name}`, description: x.meta, alternates: { canonical: "/garantie" } };
}

/** Wunsch-Garantie: Versprechen, Ablauf, Rahmen im Klartext, Fragen. Der Rahmen gilt auch für die KI-Prüfung. */
export default async function GarantiePage() {
  const { t, lang } = await getServerT();
  const x = GARANTIE_TEXT[lang] ?? GARANTIE_TEXT.de;
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd(x.f)) }} />
        <div className="sbn">
          <WunschGarantie art="seite" />
          <section className="sbn-sek">
            <h2>{x.wegH}</h2>
            <div className="sbn-k3 mpn-vier">
              {x.weg.map(([h, p], i) => <article key={h} className="sbn-karte"><span className="mpn-zahl" aria-hidden>{i + 1}</span><h3>{h}</h3><p>{p}</p></article>)}
            </div>
          </section>
          <section className="sbn-sek">
            <h2>{x.rahmenH}</h2>
            <div className="wg-rahmen">
              <article className="ist-drin"><h3>{x.drinH}</h3><ul>{x.drin.map((l) => <li key={l}><HakenKlein /><span>{l}</span></li>)}</ul></article>
              <article><h3>{x.nichtH}</h3><ul>{x.nicht.map((l) => <li key={l}><svg viewBox="0 0 16 16" aria-hidden><path d="M4 8h8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg><span>{l}</span></li>)}</ul><p>{x.nichtP}</p></article>
            </div>
          </section>
          <SbnFragen titel={x.fH} fragen={x.f} />
          <SbnMehr links={[["/preise", t("site.mpn.l2")], ["/funktionen", t("site.nav.funktionen")]]} />
        </div>
        <CtaBand />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
