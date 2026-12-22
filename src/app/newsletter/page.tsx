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

export default async function NewsletterPage({ searchParams }: { searchParams: Promise<{ stand?: string }> }) {
  const { t } = await getServerT();
  const s = (await searchParams).stand;
  const stand = STAND.find((x) => x === s);
  return (
    <div className={siteScopeClass}>
      <main className="w-full">
        <SeitenLd pfad="/newsletter" name="Newsletter" />
        <SiteNav />
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-10">
          <section className="nl-seite pb-16 pt-32 sm:pb-24 sm:pt-40">
            <h1 className="max-w-3xl">{stand ? t(`site.nl.s.${stand}.h`) : t("site.nl.h")}</h1>
            <p className="mt-5 max-w-xl text-[18px] leading-[1.5] text-soft">{stand ? t(`site.nl.s.${stand}.p`) : t("site.nl.p")}</p>
            {stand === "ok" || stand === "ab" ? (
              <Link href="/" className="site-btn mt-9 inline-flex h-12 items-center rounded-full px-7 text-[16px] font-bold transition">{t("site.nl.heim")}</Link>
            ) : (
              <NewsletterForm className="nl-gross mt-10" />
            )}
          </section>
          <SiteFooter />
        </div>
      </main>
    </div>
  );
}
