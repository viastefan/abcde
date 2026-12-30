import SeitenLd from "@/components/site/SeitenLd";
import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";

export const metadata: Metadata = {
  title: `Konto löschen — ${BRAND.name}`,
  description: `So löschst du dein ${BRAND.name}-Konto und deine Daten, in der App oder per Nachricht.`,
  alternates: { canonical: "/konto-loeschen" },
  robots: { index: true, follow: true },
};

/**
 * Öffentliche Seite „Konto löschen" (13.12.2026): Google Play verlangt
 * einen Link, über den jede Person die Löschung ihres Kontos anstoßen
 * kann, auch ohne die App zu öffnen. Der Weg in der App bleibt der
 * schnellste; hier steht, was gelöscht wird und was bleiben muss.
 */
const h2 = "mt-12 text-2xl font-bold tracking-tight";
const p = "mt-4 text-[16px] leading-[1.65] text-soft";

export default function KontoLoeschenPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="legal-main mx-auto w-full max-w-3xl px-4 sm:px-6">
        <SeitenLd pfad="/konto-loeschen" name="Konto löschen" />
        <PageHero title="Konto löschen" text={`Du kannst dein ${BRAND.name}-Konto jederzeit selbst löschen.`} />

        <section className="mt-10 w-full sm:mt-14">
          <h2 className="text-2xl font-bold tracking-tight">In der App</h2>
          <p className={p}>
            Öffne die Einstellungen, dann Datenschutz, dann „Konto löschen“. Gib zur Bestätigung deine
            E-Mail-Adresse ein. Das geht in der App für iPhone und Android und im Browser.
          </p>
          <Link prefetch={false}
            href="/login"
            className="mt-6 inline-flex h-12 items-center rounded-full bg-ink px-7 text-[16px] font-bold text-paper transition active:scale-[0.98]"
          >
            Anmelden und löschen
          </Link>

          <h2 className={h2}>Ohne Anmeldung</h2>
          <p className={p}>
            Kommst du nicht mehr in dein Konto, schreib uns von der Adresse, mit der du angemeldet bist. Die
            Adresse steht im{" "}
            <Link prefetch={false} href="/impressum" className="font-bold text-link underline-offset-4 hover:underline">
              Impressum
            </Link>
            . Wir löschen innerhalb von 30 Tagen und bestätigen es dir.
          </p>

          <h2 className={h2}>Was gelöscht wird</h2>
          <p className={p}>
            Dein Konto mit Name, E-Mail-Adresse und Profilbild, deine Hinweise und Mitteilungen, deine Verträge
            im Konto und, wenn du {BRAND.name} ohne Firma nutzt, alle deine Arbeitszeiten samt Standorten.
          </p>

          <h2 className={h2}>Was bleiben muss</h2>
          <p className={p}>
            Arbeitest du für eine Firma, sind deine Arbeitszeiten deren Unterlagen. Sie bleiben bei der Firma,
            solange das Gesetz es verlangt (Mindestlohngesetz: zwei Jahre, steuerlich bis zu zehn Jahre), und
            werden danach gelöscht. Nachrichten im Team-Chat bleiben für die anderen sichtbar.
          </p>

          <h2 className={h2}>Als Inhaber einer Firma</h2>
          <p className={p}>
            Löschst du als Inhaber, wird auch die Firma mit ihren Daten gelöscht. Wir erledigen das innerhalb
            von 30 Tagen. Bis dahin kannst du die Löschung in den Einstellungen zurücknehmen.
          </p>

          <p className={`${p} mb-20`}>
            Mehr dazu steht in der{" "}
            <Link prefetch={false} href="/datenschutz" className="font-bold text-link underline-offset-4 hover:underline">
              Datenschutzerklärung
            </Link>
            .
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
