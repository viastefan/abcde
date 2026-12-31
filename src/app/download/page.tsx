import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import InstallButton from "@/components/InstallButton";
import { APPSTORE_DA, PLAY_DA } from "@/lib/stores";
import StoreBadges from "@/components/StoreBadges";
import { Buehne, Karten, Kopf, Mehr, Seite, Teil, seite as s } from "@/components/neu/Seite";
import NeuRechner from "@/components/neu/NeuRechner";
import b from "@/components/neu/buehnen.module.css";
import l from "@/components/neu/laden.module.css";
import Iphone from "@/components/site/Iphone";
import SeitenLd from "@/components/site/SeitenLd";

const TITEL = `${BRAND.name} laden — Mac, Windows, iPhone, Android`, BESCHREIBUNG = `${BRAND.name} laden: als App am Rechner und im Browser am Handy, die Apps für iPhone und Android kommen bald. Schichtplanung und Zeiterfassung für Reinigungsfirmen, kostenlos starten.`;
export const metadata: Metadata = {
  title: TITEL,
  description: BESCHREIBUNG,
  alternates: { canonical: "/download" },
  openGraph: { type: "website", url: "/download", locale: "de_DE", siteName: BRAND.name, title: TITEL, description: BESCHREIBUNG, images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }] },
};

/**
 * Download-Seite (13.12.2026). Die Desktop-App für Mac und Windows wird außerhalb
 * gebaut und signiert (Ordner desktop/); liegen ihre Adressen in
 * NEXT_PUBLIC_DESKTOP_DMG_URL und NEXT_PUBLIC_DESKTOP_EXE_URL, stehen sie hier als Tasten.
 * Bis dahin installiert die Taste Stundello direkt aus dem Browser als
 * eigene App im Dock, das läuft heute schon.
 */
const DMG = process.env.NEXT_PUBLIC_DESKTOP_DMG_URL || "", EXE = process.env.NEXT_PUBLIC_DESKTOP_EXE_URL || "";

/** Download im neuen Stil (31.12.2026). Die Tasten sind die bisherigen: InstallButton installiert Stundello aus dem Browser und steht immer in der Karte des eigenen Geräts, die Store-Zeichen zeigen „Bald“, bis die Apps freigegeben sind. */
export default function DownloadPage() {
  return (
    <Seite>
      <SeitenLd pfad="/download" name="App laden" />
      <Kopf h1={`${BRAND.name} laden.`} grau="Überall derselbe Stand." satz="Eine App am Rechner und in der Hosentasche. Was du am Rechner planst, sieht dein Team sofort auf dem Handy.">
        <Buehne hoch><div className={b.geraete} style={{ display: "contents" }}><NeuRechner titel="Stundello am Rechner" /></div><div className={b.davor} aria-hidden><Iphone src="/media/neu/app/handy-plan.webp?v=6" /></div></Buehne>
      </Kopf>
      <Teil h="Für jedes Gerät." grau>
        <Karten spalten={2} karten={[
          { h: "Mac und Windows", p: DMG || EXE ? `Eigenes Fenster, Mitteilungen und Tastenkürzel. Laden, öffnen, anmelden.${DMG && EXE ? "" : ` Für ${DMG ? "Windows" : "den Mac"} installierst du ${BRAND.name} bis dahin aus dem Browser.`}` : `${BRAND.name} läuft als eigene App im Dock und in der Taskleiste, ohne Browser-Leiste. In Chrome und Edge mit einem Klick, in Safari über „Ablage“, dann „Zum Dock hinzufügen“.`,
            unter: <div className={l.laden}>{DMG || EXE ? <>{DMG && <a href={DMG} className={s.start}>Für Mac laden</a>}{EXE && <a href={EXE} className={s.start}>Für Windows laden</a>}<Link prefetch={false} href="/app" className={s.zweite}>Im Browser öffnen</Link></> : <InstallButton variant="website" nur="rechner" className={s.start} />}</div> },
          { h: "iPhone und Android", p: `${APPSTORE_DA && PLAY_DA ? `Hol dir ${BRAND.name} aus dem App Store oder von Google Play. Oder du öffnest` : "Die Apps für App Store und Google Play kommen bald. Bis dahin öffnest du"} diese Seite auf dem Handy und klickst auf „App installieren“: ${BRAND.name} liegt dann als App auf dem Home-Bildschirm, mit Mitteilungen.`,
            unter: <div className={l.laden}><InstallButton variant="website" nur="handy" className={s.start} /><StoreBadges /></div> },
        ]} />
        <Mehr links={[["/ablauf", "So funktioniert es"], ["/preise", "Preise"], ["/docs", "Hilfe"]]} />
      </Teil>
    </Seite>
  );
}
