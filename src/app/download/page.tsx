import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import InstallButton from "@/components/InstallButton";
import { APPSTORE_DA, PLAY_DA } from "@/lib/stores";
import StoreBadges from "@/components/StoreBadges";
import { Buehne, Karten, Kopf, Mehr, Seite, Teil } from "@/components/neu/Seite";
import NeuRechner from "@/components/neu/NeuRechner";
import b from "@/components/neu/buehnen.module.css";
import l from "@/components/neu/laden.module.css";
import Iphone from "@/components/site/Iphone";
import SeitenLd from "@/components/site/SeitenLd";

export const metadata: Metadata = {
  title: `${BRAND.name} laden — Mac, Windows, iPhone, Android`,
  description: `${BRAND.name} laden: als App am Rechner und im Browser am Handy, die Apps für iPhone und Android kommen bald. Schichtplanung und Zeiterfassung für Reinigungsfirmen, kostenlos starten.`,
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

/** Download im neuen Stil (31.12.2026). Die Tasten sind die bisherigen: InstallButton installiert Stundello aus dem Browser, die Store-Zeichen zeigen „Bald“, bis die Apps freigegeben sind. */
export default function DownloadPage() {
  return (
    <Seite>
      <SeitenLd pfad="/download" name="App laden" />
      <Kopf h1={`${BRAND.name} laden.`} grau="Überall derselbe Stand." satz="Eine App am Rechner und in der Hosentasche. Was du am Rechner planst, sieht dein Team sofort auf dem Handy.">
        <Buehne bild="segel" lage="60% 50%" hoch><div className={b.geraete} style={{ display: "contents" }}><NeuRechner titel="Stundello am Rechner" /></div><div className={b.davor} aria-hidden><Iphone src="/media/neu/app/handy-plan.webp?v=4" /></div></Buehne>
      </Kopf>
      <Teil h="Für jedes Gerät." grau>
        <Karten spalten={2} karten={[
          { z: "objekte", h: "Mac und Windows", p: DMG ? "Die Desktop-App für den Mac, signiert und von Apple geprüft. Laden, öffnen, in „Programme“ ziehen. Unter Windows installierst du Stundello aus Chrome oder Edge: App öffnen, dann oben in der Adresszeile auf „Installieren“." : `${BRAND.name} läuft als eigene App im Dock und in der Taskleiste, ohne Browser-Leiste. In Chrome und Edge mit einem Klick, in Safari über „Ablage“, dann „Zum Dock hinzufügen“.`,
            unter: <div className={l.laden}>{DMG ? <><a href={DMG}>Für Mac laden (.dmg)</a><Link prefetch={false} href="/app">App öffnen</Link></> : <InstallButton variant="website" className={l.taste} />}</div> },
          { z: "geraet", h: "iPhone und Android", p: `${APPSTORE_DA && PLAY_DA ? `Hol dir ${BRAND.name} aus dem App Store oder von Google Play. Oder du öffnest` : "Die Apps für App Store und Google Play kommen bald. Bis dahin öffnest du"} diese Seite auf dem Handy und klickst im Menü auf „App downloaden“: ${BRAND.name} liegt dann als App auf dem Home-Bildschirm, mit Mitteilungen.`,
            unter: <div className={l.laden}><StoreBadges /></div> },
        ]} />
        <Mehr links={[["/ablauf", "So funktioniert es"], ["/preise", "Preise"], ["/docs", "Hilfe"]]} />
      </Teil>
    </Seite>
  );
}
