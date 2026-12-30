import SeitenLd from "@/components/site/SeitenLd";
import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import SiteNav from "@/components/SiteNav";
import { SiteFooter, siteScopeClass } from "@/components/SiteChrome";
import NewsletterForm from "@/components/site/NewsletterForm";
import { getServerT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getServerT();
  return { title: `${t("site.nl.h")} — ${BRAND.name}`, description: t("site.nl.p"), alternates: { canonical: "/newsletter" } };
}

const STAND = ["ok", "ab", "ungueltig", "spaeter"] as const;
const THEMEN = [["app", "t1"], ["praxis", "t2"], ["branche", "t3"]] as const;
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
                <Link prefetch={false} href="/" className="site-btn nls-heim inline-flex h-12 items-center px-6 text-[15px] font-semibold transition">{t("site.nl.heim")}</Link>
              ) : (
                <>
                  <NewsletterForm className="nl-gross" />
                  {/* Die Menschen dahinter (Stefan, 26.12.2026: „echte Menschen Bilder einfügen") */}
                  <Link prefetch={false} href="/unternehmen#team" className="nls-leute">
                    <span aria-hidden>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/images/stefan-480w.webp" alt="" width={44} height={44} />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/images/ramon-960w.webp" alt="" width={44} height={44} />
                    </span>
                    <span><b>Stefan &amp; Ramon</b><small>{t("site.nl.leute")}</small></span>
                  </Link>
                </>
              )}
            </div>
            {!fertig && (
              <div className="nls-drin">
                <b>{t("site.nl.drin")}</b>
                <ul>
                  {THEMEN.map(([ico, k]) => (
                    <li key={k}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/photos/nl/${ico}.webp`} alt="" width={88} height={88} loading="lazy" decoding="async" draggable={false} /><span><b>{t(`site.nl.${k}`)}</b><span>{t(`site.nl.${k}d`)}</span></span></li>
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
