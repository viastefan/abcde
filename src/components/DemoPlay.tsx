"use client";

import Link from "next/link";
import { splitLead } from "@/lib/splitLead";
import { useT } from "@/lib/i18n/client";

/** Beweis auf der Startseite: die echte App, ein Tipp führt auf die Spielwiese /probieren. */
export default function DemoPlay() {
  const { t } = useT();
  return (
    <section id="demo" className="dp scroll-mt-28 py-20 sm:py-28">
      <div className="dp-head">
        <h2>{splitLead(t("site.demo.h2"))}</h2>
        <Link href="/probieren" className="site-btn inline-flex h-12 items-center rounded-full px-6 text-[16px] font-bold transition">{t("site.demo.start")}</Link>
      </div>
      <Link href="/probieren" className="dp-stage flaeche flaeche-blau site-keep" aria-label={t("site.demo.start")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="dp-mac" src="/media/probieren/worker-mac.jpg" alt={t("site.demo.imgAlt")} loading="lazy" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="dp-phone" src="/media/probieren/free-handy.jpg" alt="" loading="lazy" />
      </Link>
    </section>
  );
}
