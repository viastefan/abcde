import type { Metadata } from "next";
import BlogGrid from "@/components/BlogGrid";
import { StadtListe } from "@/components/site/StadtSeite";
import { PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";

export const metadata: Metadata = {
  title: "Wissen & Anleitungen — Stundello",
  description: "Anleitungen und Vergleiche rund um Zeiterfassung, Planung und Reinigung, dazu eine Seite für jede große Stadt in Deutschland, Österreich und der Schweiz.",
  alternates: { canonical: "/blog" },
};

export default function BlogPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <PageHero title="Wissen & Anleitungen." text="Kurz, ehrlich, ohne Verkaufsdruck: So holst du das Meiste aus Stundello heraus." />
        <section className="pb-14 sm:pb-20">
          <div className="mt-12">
            <BlogGrid />
          </div>
          <StadtListe />
        </section>
        <SiteFooter />
      </main>
    </div>
  );
}
