"use client";

import Link from "next/link";
import { splitLead } from "@/lib/splitLead";
import { useT } from "@/lib/i18n/client";
import { MockMac, MockPhone } from "./site/Mockup";

/** Beweis auf der Startseite: die echte App, ein Tipp führt auf die Spielwiese /probieren. */
export default function DemoPlay() {
  const { t } = useT();
  return (
    <section id="demo" className="dp scroll-mt-28 py-20 sm:py-28">
      <div className="dp-head">
        <h2>{splitLead(t("site.demo.h2"))}</h2>
        <Link prefetch={false} href="/demo-start" className="site-btn inline-flex h-12 items-center rounded-full px-6 text-[16px] font-bold transition">{t("site.demo.start")}</Link>
      </div>
      <Link prefetch={false} href="/demo-start" className="dp-stage flaeche site-keep" aria-label={t("site.demo.start")}>
        <MockMac className="dp-mac" src="/media/mockups/plan-mac.webp" alt={t("site.demo.imgAlt")} />
        <MockPhone className="dp-phone" src="/media/mockups/zettel.webp" />
      </Link>
    </section>
  );
}
