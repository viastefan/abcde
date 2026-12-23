import SeitenLd from "@/components/site/SeitenLd";
import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import SiteNav from "@/components/SiteNav";
import { SiteFooter, siteScopeClass } from "@/components/SiteChrome";
import NewsletterForm from "@/components/site/NewsletterForm";
import SiteIcon from "@/components/site/SiteIcon";
import { getServerT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getServerT();
  return { title: `${t("site.nl.h")} — ${BRAND.name}`, description: t("site.nl.p"), alternates: { canonical: "/newsletter" } };
}

const STAND = ["ok", "ab", "ungueltig", "spaeter"] as const;
const THEMEN = [["geraet", "t1"], ["wunsch", "t2"], ["objekte", "t3"]] as const;
const ABLAUF = ["a1", "a2", "a3"] as const;

/**
 * Newsletter (Stefan, 23.12.2026): links Überschrift und Anmeldung, rechts eine ruhige Karte mit den drei Themen,
 * darunter der Ablauf in drei Schritten. Nach Bestätigung oder Abmeldung steht nur die Meldung da.
 * Stil: `nls` am Ende von site-head.css.
 */
export default async function NewsletterPage({ searchParams }: { searchParams: Promise<{ stand?: string }> }) {
  const { t } = await getServerT();
  const s = (await searchParams).stand;
  const stand = STAND.find((x) => x === s);
  const fertig = stand === "ok" || stand === "ab";
  return (
    <div className={siteScopeClass}>
      <main className="w-full">
        <SeitenLd pfad="/newsletter" name="Newsletter" />
        <SiteNav />
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-10">
          <section className={`nl-seite nls${fertig ? " ist-fertig" : ""}`}>
            <div className="nls-kopf">
              <p className="bga-meta"><span className="bga-tag">{t("site.rs.news")}</span></p>
              <h1>{stand ? t(`site.nl.s.${stand}.h`) : t("site.nl.h")}</h1>
              <p className="nls-lead">{stand ? t(`site.nl.s.${stand}.p`) : t("site.nl.p")}</p>
              {fertig ? (
                <Link href="/" className="site-btn nls-heim inline-flex h-12 items-center px-6 text-[15px] font-semibold transition">{t("site.nl.heim")}</Link>
              ) : (
                <NewsletterForm className="nl-gross" />
              )}
            </div>
            {!fertig && (
              <div className="nls-drin">
                <b>{t("site.nl.drin")}</b>
                <ul>
                  {THEMEN.map(([ico, k]) => (
                    <li key={k}><SiteIcon name={ico} size={44} /><span><b>{t(`site.nl.${k}`)}</b><span>{t(`site.nl.${k}d`)}</span></span></li>
                  ))}
                </ul>
              </div>
            )}
          </section>
          {!fertig && (
            <section className="nls-ablauf">
              <h2>{t("site.nl.a.h")}</h2>
              <ol>
                {ABLAUF.map((k, i) => (
                  <li key={k}><i aria-hidden>{i + 1}</i><b>{t(`site.nl.${k}`)}</b><span>{t(`site.nl.${k}d`)}</span></li>
                ))}
              </ol>
            </section>
          )}
          <SiteFooter />
        </div>
      </main>
    </div>
  );
}
