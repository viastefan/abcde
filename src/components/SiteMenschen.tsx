"use client";

import Spitze from "@/components/site/Spitze";
import Link from "next/link";
import { useState } from "react";
import TeamKugel from "./TeamKugel";
import { useT } from "@/lib/i18n/client";

/**
 * Menschen-Kugel wieder auf der Startseite (Stefan, 14.12.2026 — „fehlt
 * auf der Website, der von Muse gebaute, siehe Screen"): Überschrift
 * zweistufig wie im Vorbild (Satz in Tinte, zweiter Satz leiser), darunter
 * Muses Porträt-Kugel (TeamKugel, Symbolbilder, Nachweis in
 * public/kugel/CREDITS.md) und ein Umschalter für die zwei Wege hinein:
 * als Firma oder als Mitarbeiter. Ein Satz und ein Link je Weg.
 */
const WEGE = {
  firma: {
    label: "site.menschen.firma.label",
    text: "site.menschen.firma.text",
    cta: "site.menschen.firma.cta",
    href: "/register",
  },
  team: {
    label: "site.menschen.team.label",
    text: "site.menschen.team.text",
    cta: "site.menschen.team.cta",
    href: "/register?von=team&rolle=team",
  },
} as const;

export default function SiteMenschen() {
  const [weg, setWeg] = useState<keyof typeof WEGE>("firma");
  const w = WEGE[weg];
  const { t } = useT();
  return (
    <section className="py-20 sm:py-32">
      <h2 className="max-w-3xl">
        {t("site.menschen.h2a")}
        <span className="block text-soft">{t("site.menschen.h2b")}</span>
      </h2>
      <p className="mt-3 text-[14px] font-medium text-soft">{t("site.menschen.symbol")}</p>

      <div className="mt-8 sm:mt-12">
        <TeamKugel />
      </div>

      <div className="mx-auto mt-10 max-w-xl">
        <div className="site-seg grid grid-cols-2 rounded-full p-1.5" role="tablist" aria-label={t("site.menschen.tabs")}>
          {(Object.keys(WEGE) as (keyof typeof WEGE)[]).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={weg === k}
              onClick={() => setWeg(k)}
              className={`rounded-full py-3 text-[17px] font-semibold transition ${weg === k ? "bg-ink text-paper" : "text-ink hover:opacity-70"}`}
            >
              {t(WEGE[k].label)}
            </button>
          ))}
        </div>
        <p className="mt-6 text-center" role="tabpanel">
          <Link prefetch={false} href={w.href} className="site-link text-[18px] font-bold">
            {t(w.cta)}<Spitze />
          </Link>
        </p>
      </div>
    </section>
  );
}
