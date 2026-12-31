import { signQr } from "@/lib/signs-qr";
import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { getServerT } from "@/lib/i18n/server";
import { SITE_URL } from "@/lib/siteurl";
import { Buehne, Fragen, Karten, Kopf, Mehr, Seite, Teil, seite as s } from "@/components/neu/Seite";
import Film from "@/components/neu/Film";
import NeuRechner from "@/components/neu/NeuRechner";
import { Objekte, Plan, Rechnung, Rundgang, Schicht, TeamLive } from "@/components/neu/Szenen";
import b from "@/components/neu/buehnen.module.css";
import Iphone from "@/components/site/Iphone";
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
      images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }],
    },
  };
}

/** Bausteine für die Gebäudereinigung — nur, was im Produkt gebaut ist. */
const BLOCKS = [
  { k: "1", icon: "objekte" },
  { k: "2", icon: "aufgaben" },
  { k: "3", icon: "rundgang" },
  { k: "4", icon: "kontrolle" },
  { k: "5", icon: "uhr" },
  { k: "6", icon: "chat" },
];

/** Uhrzeiten eines echten Ablaufs, Texte in site.gr.d1 bis d6. */
const DAY = [
  { k: 1, at: "05:40", icon: "team" },
  { k: 2, at: "06:00", icon: "uhr" },
  { k: 3, at: "07:20", icon: "preise" },
  { k: 4, at: "09:45", icon: "aufgaben" },
  { k: 5, at: "13:00", icon: "rundgang" },
  { k: 6, at: "16:30", icon: "rechnung" },
];

const ARTS = [{ k: 1, icon: "wischmop" }, { k: 2, icon: "putzmittel" }, { k: 3, icon: "krank" }, { k: 4, icon: "objekte" }, { k: 5, icon: "schluessel" }, { k: 6, icon: "foto" }];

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
      areaServed: "DE",
      audience: { "@type": "BusinessAudience", audienceType: "Gebäudereinigung" },
    },
  ],
};

const SZENE = [<TeamLive key="1" />, <Schicht key="2" />, <Objekte key="3" />, <Rundgang key="4" />, <Plan key="5" />, <Rechnung key="6" />];
const LICHT = ["fluss", "rose", "luft", "licht", "sand", "tarif-plus"];

/** Gebäudereinigung im neuen Stil (Stefan, 31.12.2026): Büro und Telefon zusammen, ein Dienstag als Film, Bausteine, Türschild, Objektarten, Auftraggeber, Regeln, Fragen. */
export default async function GebaeudereinigungPage() {
  const { t } = await getServerT();
  const titel = t("site.gr.h1"), komma = titel.indexOf(",") + 1;
  return (
    <Seite ld={jsonLd}>
      <Kopf h1={komma ? titel.slice(0, komma) : titel} grau={komma ? titel.slice(komma + 1) : undefined} satz={t("site.gr.lead")} tasten={[["/register?von=gebaeudereinigung", t("site.cta.start")], ["/wechsel", t("site.gr.switchLink")]]}>
        <Buehne bild="fluss" lage="50% 60%" hoch><div className={b.geraete} style={{ display: "contents" }}><NeuRechner titel={t("site.gr.metaTitle")} /></div><div className={b.davor} aria-hidden><Iphone src="/media/neu/app/handy-heute.webp?v=4" /></div></Buehne>
        <div className={s.zahlen}>{[1, 2, 3].map((n) => <p key={n}><b>{t(`site.gr.f${n}.b`)}</b><span>{t(`site.gr.f${n}.t`)}</span></p>)}</div>
      </Kopf>
      <Teil h={t("site.gr.d.h")} p={t("site.gr.d.p")} grau>
        <Film name={t("site.gr.d.h")} teile={DAY.map((d, i) => ({ k: d.at, h: `${d.at} ${t(`site.gr.d${d.k}.h`)}`, p: t(`site.gr.d${d.k}.p`), bild: LICHT[i], szene: SZENE[i] }))} />
      </Teil>
      <Teil h={t("site.gr.blocks.h2")}><Karten karten={BLOCKS.map((x) => ({ z: x.icon, h: t(`site.gr.b${x.k}.h`), p: t(`site.gr.b${x.k}.p`) }))} /></Teil>
      <div className={s.schild}><SiteSchild qr={signQr("https://www.stundello.de/r/muster")} /></div>
      <Teil h={t("site.gr.a.h")} grau><Karten karten={ARTS.map((x) => ({ z: x.icon, h: t(`site.gr.a${x.k}.h`), p: t(`site.gr.a${x.k}.p`) }))} /></Teil>
      <Teil h={t("site.gr.l.h")} p={t("site.gr.l.p")}>
        <div className={s.regeln}>{LAW.map((l) => <article key={l.k}><b>{t(`site.gr.l${l.k}.b`)}</b><h3>{t(`site.gr.l${l.k}.h`)}</h3><p>{t(`site.gr.l${l.k}.p`)}</p><a href={l.url} target="_blank" rel="noreferrer">{l.src}</a></article>)}</div>
        <p className={s.fussnote}>{t("site.gr.l.note")}</p>
      </Teil>
      <Fragen h={t("site.gr.faq.h")} fragen={[1, 2, 3, 4, 5].map((n) => [t(`site.gr.q${n}.q`), t(`site.gr.q${n}.a`)])} grau><Mehr links={[["/preise", t("site.nav.preise")], ["/reinigung", t("site.nav.reinigung")]]} /></Fragen>
    </Seite>
  );
}
