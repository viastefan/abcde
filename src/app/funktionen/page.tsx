import type { Metadata } from "next";
import FunktionenIndex from "@/components/neu/FunktionenIndex";
import Gesichter from "@/components/neu/Gesichter";
import { Karten, Kopf, Seite, Teil, seite as s } from "@/components/neu/Seite";
import Tagesfilm from "@/components/neu/Tagesfilm";
import Iphone from "@/components/site/Iphone";
import { BRAND } from "@/lib/brand";
import { getServerT } from "@/lib/i18n/server";
import { MARKT_WEBSITE } from "@/lib/market-switch";
import { SITE_URL } from "@/lib/siteurl";

export const metadata: Metadata = {
  title: `Funktionen — ${BRAND.name}`,
  description:
    "Alle Funktionen von Stundello in zehn Gruppen: Zeiten, Pläne und Putzpläne, Protokoll, Berichte, Team und Chat, Abwesenheiten, Lohn und Steuer, KI-Steuerung.",
  alternates: { canonical: "/funktionen" },
  openGraph: {
    type: "website",
    url: "/funktionen",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Funktionen — ${BRAND.name}`,
    description:
      "Starten, planen, dokumentieren, abrechnen: alles in einer App. Zehn Gruppen, je Funktion ein Satz.",
    images: [{ url: "/og-stundello.png?v=7", width: 1200, height: 630, alt: BRAND.name }],
  },
};

/** Zehn Gruppen: Schlüssel, Zeichen, Zahl der Funktionen und ein Verweis. Alle Texte stehen in vier Sprachen unter site.fu.<Schlüssel>. */
const GRUPPEN: [k: string, icon: string, n: number, href?: string][] = [
  ["zeiten", "uhr", 4], ["plan", "kalender", 4], ["protokoll", "schloss", 4, "/sicherheit"], ["berichte", "dokumente", 4], ["team", "team", 4],
  ["material", "aufgaben", 3], ["abwesend", "sanduhr", 2], ["lohn", "geld", 3], ["ausgaben", "rechnung", 3], ["ki", "nello", 2, "/konnektoren"],
];
/** Motivation: Zeichen und Schlüssel (site.fu.spiel.*). Eine Rangliste gibt es nicht (lib/game.ts). */
const SPIEL = ["geld", "pokal", "wunsch"];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${SITE_URL}/funktionen`,
  name: `Funktionen — ${BRAND.name}`,
  url: `${SITE_URL}/funktionen`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#app` },
};

/** Was im Arbeitstag oben nicht vorkommt: der Akku-Sauger, dann echte Bildschirme der iPhone-App (31.12.2026) mit Überschrift und Satz. */
const REGAL: [bild: string, h: string, p: string][] = [["", "site.fs.geraete", "site.fs.geraete.p"], ["aufgaben", "site.vid.4.tab", "site.vid.4.t"], ["freigaben", "site.nz.zeit.h", "site.film.4.text"], ["stunden", "site.vid.3.tab", "site.vid.3.t"]];
const REST = ["wissen", "vertraege", ...(MARKT_WEBSITE ? ["markt"] : [])];

/** Funktionen im neuen Stil (Stefan, 31.12.2026): ein Arbeitstag zum Durchscrollen, dann die übrigen Bereiche, der Rechner im Büro, alle Funktionen nach Gruppen, das Türschild. */
export default async function FunktionenPage() {
  const { t } = await getServerT();
  const gruppen = GRUPPEN.map(([k, icon, n, href]) => ({
    title: t(`site.fu.${k}.h`), icon, intro: t(`site.fu.${k}.p`), link: href ? { href, label: t(`site.fu.${k}.l`) } : undefined,
    features: Array.from({ length: n }, (_, i) => ({ title: t(`site.fu.${k}.${i + 1}h`), text: t(`site.fu.${k}.${i + 1}p`) })),
  }));
  /* eslint-disable @next/next/no-img-element */
  return (
    <Seite krume={["/funktionen", "Funktionen"]} ld={jsonLd}>
      <Kopf h1={t("site.fs.h")} grau={t("site.neu.fk.h2")} satz={t("site.neu.fk.p")} tasten={[["/register?von=funktionen", t("site.cta.start")], ["/preise", t("site.nav.preise")]]} />
      <Tagesfilm />
      <Teil h={t("site.neu.fk.rest")} hell={t("site.neu.fk.rest2")} grau>
        <div className={s.regal}>
          {REGAL.map(([b, h, p]) => <article key={h}><h3>{t(h)}</h3><p>{t(p)}</p><div aria-hidden>{!b ? <><img data-frei src="/media/neu/geraete/sauger.webp" width={875} height={1655} alt="" loading="lazy" draggable={false} /><span data-schild><Gesichter wer={["Lena"]} size={34} /><span><b>{t("site.fu.sauger")}</b>Lena · Praxis Dr. Sommer</span></span></> : <Iphone src={`/media/neu/app/handy-${b}.webp?v=6`} />}</div></article>)}
        </div>
        <Karten spalten={2} karten={REST.map((k) => ({ h: t(`site.fs.${k}`), p: t(`site.fs.${k}.p`) }))} />
      </Teil>
      <Teil h={t("site.neu.fk.buero")} hell={t("site.neu.fk.buero2")}>
        {/* Das Video der alten Seite bleibt (Stefan, 31.12.2026). */}
        <video className={s.video} autoPlay muted loop playsInline preload="metadata" width={1600} height={900} poster="/media/buero/buero-desktop-poster.webp?v=11" aria-label={t("site.fu.video")}>
          <source src="/media/buero/buero-desktop-m.mp4?v=11" type="video/mp4" media="(max-width: 860px)" />
          <source src="/media/buero/buero-desktop.mp4?v=11" type="video/mp4" />
        </video>
      </Teil>
      <Teil h={t("site.fu.alle")} hell={t("site.fu.plus")} grau id="ki-steuerung"><FunktionenIndex gruppen={gruppen} /></Teil>
      <Teil h={t("site.fu.spiel.h")} hell={t("site.fu.spiel.p")} id="spiel"><Karten karten={SPIEL.map((z) => ({ z, h: t(`site.fu.spiel.${z}.h`), p: t(`site.fu.spiel.${z}.p`) }))} /></Teil>
    </Seite>
  );
}
