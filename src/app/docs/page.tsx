import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { DOC_GROUPS, readMinutes } from "@/lib/docs";
import DocsAsk from "@/components/site/DocsAsk";

export const metadata: Metadata = {
  title: `Docs — ${BRAND.name}`,
  description:
    "Die Schifta-Dokumentation: Erste Schritte, Alltag, Planung mit Auto-Einteilung, Betrieb und Technik — kurz und ehrlich erklärt.",
  alternates: { canonical: "/docs" },
};

/**
 * Docs-Start im forma-Muster (Stefan, 13.12.2026, 19:36 Uhr): Brotkrümel,
 * große Überschrift fett + grau, Kategorie-Leiste mit Anzahl, ein
 * Einstiegs-Hinweis und dann EINE nummerierte Liste: Kategorie und
 * Lesezeit, Titel, ein Satz, „Weiterlesen".
 */
export default function DocsPage() {
  let n = 0;
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="docs-main mx-auto w-full max-w-4xl px-5 pb-24 sm:px-8">
        <nav aria-label="Brotkrümel" className="docs-crumb">
          <Link href="/">Start</Link>
          <span aria-hidden>/</span>
          <span aria-current="page">Docs</span>
        </nav>
        <h1 className="docs-h1">
          Docs. <span className="lead-soft">Alles zu Schifta, kurz erklärt und ohne Fachwörter. Nur, was die App wirklich kann.</span>
        </h1>

        <nav aria-label="Kategorien" className="docs-cats">
          {DOC_GROUPS.map((g) => (
            <a key={g.id} href={`#${g.id}`} className="docs-cat">
              {g.title}
              <span>{g.pages.length}</span>
            </a>
          ))}
        </nav>

        <Link href="/docs/erste-schritte" className="docs-promo">
          <span className="min-w-0">
            <span className="block text-[19px] font-extrabold tracking-[-0.02em]">Neu bei Schifta?</span>
            <span className="mt-1 block text-[16px] font-semibold opacity-80">In fünf Minuten von der Anmeldung zur ersten Schicht.</span>
          </span>
          <span className="docs-promo-go">
            Los geht&apos;s <span aria-hidden>→</span>
          </span>
        </Link>

        {DOC_GROUPS.map((g) => (
          <section key={g.id} id={g.id} className="docs-group">
            <h2 className="docs-gh">{g.title}</h2>
            <ol className="docs-list">
              {g.pages.map((p) => {
                n += 1;
                return (
                  <li key={p.slug} className="docs-item">
                    <span className="docs-no" aria-hidden>
                      {String(n).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <p className="docs-meta">
                        {g.title} · {readMinutes(p)} Min. Lesezeit
                      </p>
                      <h3 className="docs-title">
                        <Link href={`/docs/${p.slug}`}>{p.title}</Link>
                      </h3>
                      <p className="docs-ex">{p.intro}</p>
                      <Link href={`/docs/${p.slug}`} className="site-arrow-link docs-more">
                        Weiterlesen <span aria-hidden>→</span>
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}

        <DocsAsk />
      </main>
      <SiteFooter />
      <SiteChat />
    </div>
  );
}
