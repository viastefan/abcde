import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import InstallButton from "@/components/InstallButton";
import { PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";

export const metadata: Metadata = {
  title: `${BRAND.name} laden — Mac, Windows, iPhone, Android`,
  description: `${BRAND.name} als App für den Rechner und das Handy.`,
  alternates: { canonical: "/download" },
};

/**
 * Download-Seite (13.12.2026). Die Mac-App (.dmg) wird außerhalb gebaut,
 * signiert und von Apple beglaubigt (Ordner desktop/); liegt ihre
 * Adresse in NEXT_PUBLIC_DESKTOP_DMG_URL, ist sie hier die Haupttaste.
 * Bis dahin installiert die Taste Stundello direkt aus dem Browser als
 * eigene App im Dock, das läuft heute schon.
 */
const DMG = process.env.NEXT_PUBLIC_DESKTOP_DMG_URL || "";
const h2 = "text-2xl font-bold tracking-tight";
const p = "mt-3 text-[16px] leading-[1.6] text-soft";

export default function DownloadPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <PageHero title={`${BRAND.name} laden.`} text="Eine App, überall derselbe Stand: am Rechner und in der Hosentasche." />

        <section className="mt-12 grid gap-5 sm:mt-16 md:grid-cols-2">
          <div className="rounded-[28px] bg-fill p-7 sm:p-9">
            <h2 className={h2}>Mac und Windows</h2>
            {DMG ? (
              <>
                <p className={p}>Die Desktop-App für den Mac, signiert und von Apple geprüft. Laden, öffnen, in „Programme“ ziehen.</p>
                <a
                  href={DMG}
                  className="site-btn mt-7 inline-flex h-12 items-center gap-2 rounded-full px-6 text-[16px] font-bold transition"
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14" />
                  </svg>
                  Für Mac laden (.dmg)
                </a>
                <p className="mt-4 text-[15px] leading-[1.5] text-soft">
                  Unter Windows installierst du {BRAND.name} aus Chrome oder Edge:{" "}
                  <Link href="/app" className="font-bold text-link underline-offset-4 hover:underline">App öffnen</Link>, dann oben in der Adresszeile auf „Installieren“.
                </p>
              </>
            ) : (
              <>
                <p className={p}>
                  {BRAND.name} läuft als eigene App im Dock und in der Taskleiste, ohne Browser-Leiste. In Chrome und Edge
                  mit einem Klick, in Safari über „Ablage“, dann „Zum Dock hinzufügen“.
                </p>
                <div className="mt-7">
                  <InstallButton variant="website" className="site-btn inline-flex h-12 items-center !px-6 !py-0 !text-[16px] !font-bold" />
                </div>
              </>
            )}
          </div>

          <div className="rounded-[28px] bg-fill p-7 sm:p-9">
            <h2 className={h2}>iPhone und Android</h2>
            <p className={p}>
              Öffne diese Seite auf dem Handy und tippe oben auf „Downloaden“. {BRAND.name} liegt dann als App auf dem
              Home-Bildschirm, mit Mitteilungen.
            </p>
            <Link href="/register?von=download" className="book-call-btn mt-7 inline-flex h-12 items-center rounded-full px-6 text-[16px] font-bold transition">
              Kostenlos starten
            </Link>
          </div>
        </section>

        <div className="mt-20">
          <SiteFooter />
        </div>
      </main>
    </div>
  );
}
