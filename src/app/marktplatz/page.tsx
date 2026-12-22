import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import SiteRadar from "@/components/site/SiteRadar";
import { SbnFragen, SbnKopf, SbnMehr, faqLd } from "@/components/site/SeitenTeile";
import { getServerT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getServerT();
  return { title: `${t("site.mp.metaTitle")} | ${BRAND.name}`, description: t("site.mp.metaDesc"), alternates: { canonical: "/marktplatz" } };
}

/**
 * Marktplatz (Stefan, 22.12.2026): neu im System der Unterseiten gebaut. Kopf, Radar als Bühne,
 * zwei Seiten als einzelne Kästen, Ablauf in vier Kästen, Team, Fragen. Texte unverändert aus site.mp.*.
 */
export default async function MarktplatzPage() {
  const { t } = await getServerT();
  const fragen = [1, 2, 3, 4, 5].map((n) => [t(`site.mp.q${n}`), t(`site.mp.a${n}`)] as [string, string]);
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd(fragen)) }} />
        <div className="sbn mpn">
          <SbnKopf h1={<>{t("site.mp.h")} <span className="mpn-soft">{t("site.mp.hp")}</span></>} text={t("site.mp.p")}>
            <Link href="/register?von=marktplatz" className="site-btn inline-flex h-12 items-center px-5 text-[15px] font-semibold">{t("site.mp.join")}</Link>
            <Link href="/demo-start?as=free" className="sbn-link">{t("site.mp.try")}</Link>
          </SbnKopf>

          <div className="mpn-buehne mp is-page site-keep" id="marktplatz"><SiteRadar /></div>

          <section className="sbn-sek mpn-zwei">
            {(["frei", "firma"] as const).map((k) => (
              <article key={k} className="sbn-karte mpn-seite">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/icons3d/bunt/${k === "frei" ? "pokal" : "objekte"}.png`} alt="" width={48} height={48} loading="lazy" />
                <h2>{t(`site.mp.${k}.h`)}</h2>
                <ol>{[1, 2, 3].map((n) => <li key={n}><i aria-hidden>{n}</i><span><b>{t(`site.mp.${k}.${n}`)}</b>{t(`site.mp.${k}.${n}p`)}</span></li>)}</ol>
                <Link href={k === "frei" ? "/register?von=marktplatz" : "/register?von=marktplatz-betrieb"} className="mpn-cta">{t(`site.mp.${k}.cta`)}<svg width="6" height="10" viewBox="0 0 6 10" fill="none" aria-hidden><path d="M1 1l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></Link>
              </article>
            ))}
          </section>

          <section className="sbn-sek">
            <h2>{t("site.mp.ab.h")} <span className="mpn-soft">{t("site.mp.ab.hs")}</span></h2>
            <div className="sbn-k3 mpn-vier">
              {[1, 2, 3, 4].map((n) => (
                <article key={n} className="sbn-karte">
                  <span className="mpn-zahl" aria-hidden>{n}</span>
                  <h3>{t(`site.mp.ab.s${n}`)}</h3>
                  <p>{t(`site.mp.ab.s${n}p`)}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="sbn-sek sbn-los mpn-team">
            <div>
              <h2>{t("site.mp.team.h")}</h2>
              <p>{t("site.mp.team.p")}</p>
            </div>
            <div className="sbn-acts">
              <Link href="/register?von=marktplatz" className="site-btn inline-flex h-12 items-center px-5 text-[15px] font-semibold">{t("site.mp.join")}</Link>
            </div>
          </section>

          <SbnFragen titel={t("site.mp.faq")} fragen={fragen} />
          <SbnMehr links={[["/berufe", t("site.mpn.l1")], ["/preise", t("site.mpn.l2")], ["/ablauf", t("site.hero.more")]]} />
        </div>
        <CtaBand />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
