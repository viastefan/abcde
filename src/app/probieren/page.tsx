import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import Probieren from "@/components/site/Probieren";
import { getServerT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getServerT();
  return { title: `${t("site.pb.metaTitle")} | ${BRAND.name}`, description: t("site.pb.metaDesc"), alternates: { canonical: "/probieren" } };
}

/** Spielwiese (Stefan, 15.12.2026). Der TestFlight-Link kommt aus NEXT_PUBLIC_TESTFLIGHT_URL. */
export default function ProbierenPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-[1320px] px-5 sm:px-8 lg:px-10">
        <Probieren testflight={process.env.NEXT_PUBLIC_TESTFLIGHT_URL || ""} />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
