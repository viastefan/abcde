import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import SiteMarkt from "@/components/site/SiteMarkt";
import { getServerT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getServerT();
  return { title: `${t("site.mp.metaTitle")} | ${BRAND.name}`, description: t("site.mp.metaDesc"), alternates: { canonical: "/marktplatz" } };
}

/** Marktplatz (Stefan, 15.12.2026): Aufträge für Selbstständige, Hilfe für Betriebe. */
export default async function MarktplatzPage() {
  const { t } = await getServerT();
  const faq = [1, 2, 3, 4, 5].map((n) => ({ q: t(`site.mp.q${n}`), a: t(`site.mp.a${n}`) }));
  const ld = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="w-full">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-10">
          <SiteMarkt page />

          <section className="mp-two site-keep">
            {(["frei", "firma"] as const).map((k) => (
              <div key={k} className={`mp-side is-${k}`}>
                <h2>{t(`site.mp.${k}.h`)}</h2>
                <ol>{[1, 2, 3].map((n) => <li key={n}><b>{t(`site.mp.${k}.${n}`)}</b>{t(`site.mp.${k}.${n}p`)}</li>)}</ol>
                <Link href={k === "frei" ? "/register?von=marktplatz" : "/register?von=marktplatz-betrieb"}>{t(`site.mp.${k}.cta`)}</Link>
              </div>
            ))}
          </section>

          <section className="un mp-ablauf">
            <h2>{t("site.mp.ab.h")} <span>{t("site.mp.ab.hs")}</span></h2>
            <div className="un-grid4">
              {[1, 2, 3, 4].map((n) => (
                <article key={n} className="un-schritt">
                  <span className="un-zahl" aria-hidden>{n}</span>
                  <h3>{t(`site.mp.ab.s${n}`)}</h3>
                  <p>{t(`site.mp.ab.s${n}p`)}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="mp-team site-keep">
            <div className="mp-faces" aria-hidden><i /><i /><i /><i /></div>
            <h2>{t("site.mp.team.h")} <span>{t("site.mp.team.p")}</span></h2>
          </section>

          <section className="mp-faq site-keep">
            <h2>{t("site.mp.faq")}</h2>
            {faq.map((f) => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
          </section>

          <CtaBand />
          <SiteFooter />
        </div>
      </main>
      <SiteChat />
    </div>
  );
}
