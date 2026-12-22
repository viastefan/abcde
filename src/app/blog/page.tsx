import SeitenLd from "@/components/site/SeitenLd";
import type { Metadata } from "next";
import BlogListe from "@/components/site/BlogListe";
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
        <SeitenLd pfad="/blog" name="Blog" typ="Blog" />
        <PageHero title="Wissen & Anleitungen." text="Was Inhaber und Disponenten in der Gebäudereinigung wissen sollten: Lohn, Recht, Planung und Qualität. Jeden Tag ein neuer Beitrag, mit Quelle." />
        <section className="pb-14 sm:pb-20">
          <div className="mt-12">
            <BlogListe />
          </div>
          <StadtListe />
        </section>
        <SiteFooter />
      </main>
    </div>
  );
}
