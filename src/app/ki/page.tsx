import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { TARIFE } from "@/lib/tarif";
import { CtaBand, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import SiteKi from "@/components/site/SiteKi";
import SiteSicher from "@/components/site/SiteSicher";
import KiHero from "@/components/site/KiHero";
import IrisCharacter from "@/components/site/IrisCharacter";
import { getServerT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getServerT();
  return {
    title: `${t("site.ki.metaTitle")} — ${BRAND.name}`,
    description: t("site.ki.metaDesc"),
    alternates: { canonical: "/ki" },
  };
}

/** Eigene Unterseite „Schifta KI" (Stefan, 13.12.2026, 19:05 Uhr). */
export default async function KiPage() {
  const { t } = await getServerT();
  const abilities = [1, 2, 3, 4, 5];
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="w-full">
        <KiHero />
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-10">
          <IrisCharacter />
          <SiteKi more={false} />

          <section className="kip-week site-keep">
            <div>
              <h2 className="kip-h2">{t("site.ki.wk.h")}</h2>
              <p className="kip-p">{t("site.ki.wk.p")}</p>
              <p className="kip-note">{t("site.ki.wk.note", { tarif: TARIFE.ultra.name })}</p>
            </div>
            <div className="kip-weekart" aria-hidden>
              <div className="kip-days">
                {["Mo", "Di", "Mi", "Do", "Fr"].map((d, i) => (
                  <div key={d} className="kip-day" style={{ animationDelay: `${i * 0.18}s` }}>
                    <span>{d}</span>
                    <i />
                    <i />
                    {i !== 3 && <i />}
                  </div>
                ))}
              </div>
              <span className="kip-auto">{t("site.ki.wk.btn")}</span>
            </div>
          </section>

          <section className="kip-ab site-keep">
            <h2 className="kip-h2">{t("site.ki.ab.h")}</h2>
            <div className="kip-ab-grid">
              {abilities.map((n) => (
                <article key={n} className={`kip-ab-card kip-ab-${n}`}>
                  <h3>{t(`site.ki.ab${n}.h`)}</h3>
                  <p>{t(`site.ki.ab${n}.p`)}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="kip-tf site-keep">
            <h2 className="kip-h2">{t("site.ki.tf.h")}</h2>
            <div className="kip-tf-grid">
              {(["free", "team", "ultra"] as const).map((k) => (
                <div key={k} className={`kip-tf-card ${k === "ultra" ? "is-top" : ""}`}>
                  <b>{TARIFE[k].name}</b>
                  <p>{t(`site.ki.tf.${k}`)}</p>
                </div>
              ))}
            </div>
            <Link href="/preise" className="ki-more kip-link">
              {t("site.nav.preise")}
              <span aria-hidden>→</span>
            </Link>
          </section>

          <SiteSicher />
          <CtaBand />
          <SiteFooter />
        </div>
      </main>
      <SiteChat />
    </div>
  );
}
