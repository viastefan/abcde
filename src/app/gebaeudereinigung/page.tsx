import { signQr } from "@/lib/signs-qr";
import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { getServerT } from "@/lib/i18n/server";
import { SITE_URL } from "@/lib/siteurl";
import { Fragen, Kopf, Mehr, Seite, Teil, seite as s } from "@/components/neu/Seite";
import Grafik from "@/components/neu/Grafiken";
import Haus from "@/components/neu/Haus";
import h from "@/components/neu/haus.module.css";
import Mosaik, { type Stein } from "@/components/neu/Motive";
import SiteSchild from "@/components/site/SiteSchild";

const OG_LOCALE = { de: "de_DE", en: "en_GB", pl: "pl_PL", ru: "ru_RU" } as const;

export async function generateMetadata(): Promise<Metadata> {
  const { t, lang } = await getServerT();
  return {
    title: `${t("site.gr.metaTitle")} — ${BRAND.name}`,
    description: t("site.gr.metaDesc"),
    alternates: { canonical: "/gebaeudereinigung" },
    openGraph: {
      type: "website",
      url: "/gebaeudereinigung",
      locale: OG_LOCALE[lang],
      siteName: BRAND.name,
      title: `${t("site.gr.metaTitle")} — ${BRAND.name}`,
      description: t("site.gr.metaDesc"),
      images: [{ url: "/og-stundello.png?v=7", width: 1200, height: 630, alt: BRAND.name }],
    },
  };
}

/** Bausteine für die Gebäudereinigung — nur, was im Produkt gebaut ist. */
const BLOCKS: [n: number, m: Stein["m"]][] = [[2, "plan"], [4, "kunde"], [6, "sprachen"]];

/** Uhrzeiten eines echten Ablaufs, Texte in site.gr.d1 bis d6. */
const DAY = ["05:40", "06:00", "07:20", "10:05", "13:00", "16:30"];
/** Texte des Raum-Schilds (site.rs.*), auf dem Server übersetzt. */
const SCHILD = ["h", "p", "try", "scan", "signH", "signP", "room", "site", "step1", "step2", "step3"];


/** Pflichten in Deutschland, geprüft am 15.12.2026. Neue Zahlen nur mit Quelle eintragen. */
const LAW = [
  { k: 1, src: "§ 17 MiLoG", url: "https://www.gesetze-im-internet.de/milog/__17.html" },
  { k: 2, src: "§ 17 MiLoG", url: "https://www.gesetze-im-internet.de/milog/__17.html" },
  { k: 3, src: "§ 4 ArbZG", url: "https://www.gesetze-im-internet.de/arbzg/__4.html" },
  { k: 4, src: "§ 2a SchwarzArbG", url: "https://www.gesetze-im-internet.de/schwarzarbg_2004/__2a.html" },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}/gebaeudereinigung`,
      name: `Software für Gebäudereinigung — ${BRAND.name}`,
      url: `${SITE_URL}/gebaeudereinigung`,
      inLanguage: "de",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#app` },
    },
    {
      "@type": "Service",
      name: "Zeiterfassung und Schichtplanung für die Gebäudereinigung",
      serviceType: "BusinessApplication",
      provider: { "@id": `${SITE_URL}/#organization` },
      areaServed: ["DE", "AT", "CH"],
      audience: { "@type": "BusinessAudience", audienceType: "Gebäudereinigung" },
    },
  ],
};


/** Gebäudereinigung im neuen Stil (Stefan, 31.12.2026): ein Dienstag am Modellhaus, Bausteine als Mosaik, Türschild, Objektarten als Fotowand, Regeln mit großen Zahlen, Fragen. */
export default async function GebaeudereinigungPage() {
  const { t } = await getServerT();
  const titel = t("site.gr.h1"), komma = titel.indexOf(",") + 1;
  return (
    <Seite krume={["/gebaeudereinigung", "Gebäudereinigung"]} ld={jsonLd}>
      <Kopf h1={komma ? titel.slice(0, komma) : titel} grau={komma ? titel.slice(komma + 1) : undefined} satz={t("site.gr.lead")} tasten={[["/register?von=gebaeudereinigung", t("site.cta.start")], ["/wechsel", t("site.gr.switchLink")]]}>
        <Haus name={t("site.gr.d.h")} karten={(["vertretung", "schicht", "material", "rundgang", "kunde", "zettel"] as const).map((n) => <Grafik key={n} n={n} frei start={DAY[1]} />)} tag={DAY.map((um, i) => ({ um, h: t(`site.gr.d${i + 1}.h`), p: t(`site.gr.d${i + 1}.p`) }))} />
        <div className={s.spalten}>{[1, 2, 3].map((n) => <p key={n}><b>{t(`site.gr.f${n}.b`)}</b>{t(`site.gr.f${n}.t`)}</p>)}</div>
      </Kopf>
      <Teil h={t("site.gr.blocks.h2")} grau><Mosaik steine={BLOCKS.map(([n, m]) => ({ m, h: t(`site.gr.b${n}.h`), p: t(`site.gr.b${n}.p`) }))} /></Teil>
      <div className={s.schild}><SiteSchild qr={signQr(`${SITE_URL}/r/muster`)} texte={Object.fromEntries(SCHILD.map((k) => [k, t(`site.rs.${k}`)]))} /></div>
      <Teil h={t("site.gr.a.h")} grau>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div className={h.wand}>{[1, 2, 3, 4, 5, 6].map((n) => <article key={n}><img src={`/media/neu/arten/art-${n}.webp`} width={860} height={1200} alt="" loading="lazy" draggable={false} /><div><h3>{t(`site.gr.a${n}.h`)}</h3><p>{t(`site.gr.a${n}.p`)}</p></div></article>)}</div>
      </Teil>
      <Teil h={t("site.gr.l.h")} p={t("site.gr.l.p")}>
        <div className={h.regeln}>{LAW.map((l) => <article key={l.k}><h3>{t(`site.gr.l${l.k}.h`)}</h3><p>{t(`site.gr.l${l.k}.p`)}</p><div><b>{t(`site.gr.l${l.k}.b`)}</b><a href={l.url} target="_blank" rel="noreferrer">{l.src}</a></div></article>)}</div>
        <p className={s.fussnote}>{t("site.gr.l.note")}</p>
      </Teil>
      <Fragen h={t("site.gr.faq.h")} fragen={[1, 2, 3, 4, 5].map((n) => [t(`site.gr.q${n}.q`), t(`site.gr.q${n}.a`)])} grau><Mehr links={[["/preise", t("site.nav.preise")], ["/reinigung", t("site.nav.reinigung")]]} /></Fragen>
    </Seite>
  );
}
