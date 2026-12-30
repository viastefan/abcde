"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n/client";
import SiteRadar from "./SiteRadar";

/** Marktplatz auf der Startseite und als Kopf von /marktplatz (`page`). */
export default function SiteMarkt({ page = false }: { page?: boolean }) {
  const { t } = useT();
  const H = page ? "h1" : "h2";
  return (
    <section className={`mp ${page ? "is-page" : ""}`} id="marktplatz">
      <div className="mp-copy">
        <H className="szene-h2">{t("site.mp.h")} <span className="lead-soft">{t(page ? "site.mp.hp" : "site.mp.p")}</span></H>
        <div className="mp-cta">
          <Link prefetch={false} href={page ? "/register?von=marktplatz" : "/marktplatz"} className="site-btn inline-flex h-12 items-center rounded-full px-6 text-[16px] font-bold transition">{t(page ? "site.mp.join" : "site.mp.more")}</Link>
          <Link prefetch={false} href="/demo-start?as=free" className="book-call-btn inline-flex h-12 items-center rounded-full px-6 text-[16px] font-bold transition">{t("site.mp.try")}</Link>
        </div>
      </div>
      <SiteRadar />
    </section>
  );
}
