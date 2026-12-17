import type { Metadata } from "next";
import BlogGrid from "@/components/BlogGrid";
import { StadtListe } from "@/components/site/StadtSeite";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";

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
        <section className="py-14 sm:py-20">
          <h1 className="max-w-2xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
            Wissen &amp; Anleitungen
          </h1>
          <p className="mt-4 max-w-xl text-[16px] leading-[1.55] text-soft">
            Kurz, ehrlich, ohne Verkaufsdruck: So holst du das Meiste aus Stundello heraus.
          </p>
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
