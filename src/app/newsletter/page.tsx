import type { Metadata } from "next";
import Link from "next/link";
import NewsletterForm from "@/components/site/NewsletterForm";
import { PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";

export const metadata: Metadata = {
  title: "Newsletter | Stundello",
  description: "Neue Beiträge zu Lohn, Recht und Planung in der Gebäudereinigung und Neuerungen in Stundello, per E-Mail. Abmelden jederzeit mit einem Klick.",
  alternates: { canonical: "/newsletter" },
};

const STATUS: Record<string, string> = {
  bestaetigt: "Danke, deine Anmeldung ist bestätigt.",
  abgemeldet: "Du bist abgemeldet. Wir schreiben dir nicht mehr.",
  ungueltig: "Dieser Link ist nicht gültig oder abgelaufen. Melde dich einfach noch einmal an.",
  probe: "Das war eine Probe-Mail. Hier meldet sich niemand ab.",
};

export default async function NewsletterPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const msg = status ? STATUS[status] : "";
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <PageHero title="Newsletter." text="Neue Beiträge zu Lohn, Recht und Planung in der Gebäudereinigung und Neuerungen in Stundello. Nur wenn es etwas Neues gibt, nie Werbung von Dritten." />
        <section className="pb-14 pt-10 sm:pb-20">
          {msg && <p className="mb-8 text-[18px] font-bold text-ink" role="status">{msg}</p>}
          <NewsletterForm source="newsletter-seite" />
          <p className="mt-8 max-w-xl text-[15px] text-soft">Gelesen wird zuerst im <Link href="/blog" className="underline">Wissen</Link>. Der Newsletter fasst die neuen Beiträge zusammen.</p>
        </section>
        <SiteFooter />
      </main>
    </div>
  );
}
