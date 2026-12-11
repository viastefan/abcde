import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { DOC_GROUPS } from "@/lib/docs";

export const metadata: Metadata = {
  title: `Docs — ${BRAND.name}`,
  description:
    "Die Schifta-Dokumentation: Erste Schritte, Alltag, Planung mit Auto-Einteilung, Betrieb und Technik — kurz und ehrlich erklärt.",
  alternates: { canonical: "/docs" },
};

/**
 * Docs-Start (Muster: Festag-Docs): Gruppen mit ihren Seiten als
 * ruhige Karten — ein Gedanke je Gruppe, alles linksbündig.
 */
export default function DocsPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-5 pb-24 sm:px-8">
        <PageHero
          title="Docs"
          text="Alles zu Schifta — kurz erklärt, ohne Kleingedrucktes. Wähle ein Thema."
        />
        <div className="grid gap-4 md:grid-cols-2">
          {DOC_GROUPS.map((group) => (
            <section key={group.id} className="rounded-card bg-fill p-7">
              <h2 className="text-[22px] font-bold tracking-tight">
                <Link href={`/docs/${group.pages[0].slug}`} className="transition hover:text-primary">
                  {group.title}
                </Link>
              </h2>
              <ul className="mt-4 flex flex-col gap-2">
                {group.pages.map((p) => (
                  <li key={p.slug}>
                    <Link
                      href={`/docs/${p.slug}`}
                      className="text-[15.5px] font-semibold text-soft transition hover:text-primary"
                    >
                      {p.title} →
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>
      <SiteFooter />
      <SiteChat />
    </div>
  );
}
