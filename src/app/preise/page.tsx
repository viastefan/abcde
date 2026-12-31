import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { Fragen, Karten, Kopf, Mehr, Seite, Teil } from "@/components/neu/Seite";
import Preise from "@/components/neu/Preise";
import Wunsch from "@/components/neu/Wunsch";
import { Haken } from "@/components/neu/Szenen";
import s from "@/components/neu/preise.module.css";
import { ABRECHNUNG_TX, PREIS_TX } from "@/lib/preis-texte";
import { GARANTIE_TEXT } from "@/lib/garantie-text";
import { GARANTIE_EUR, JAHR_BEZAHLTE_MONATE, STAFFEL_AB, TEAM_STAFFEL_EUR, ULTRA_STAFFEL_EUR, einstieg, euro, monatspreis } from "@/lib/tarif";
import { TEAM_PREIS_EUR_PRO_PERSON as TP, ULTRA_PREIS_EUR_PRO_PERSON as UP } from "@/lib/tarif";
import { getServerT } from "@/lib/i18n/server";
import { SITE_URL } from "@/lib/siteurl";


const OG_LOCALE = { de: "de_DE", en: "en_GB", pl: "pl_PL", ru: "ru_RU" } as const;

export async function generateMetadata(): Promise<Metadata> {
  const { t, lang } = await getServerT();
  return {
    title: `${t("site.preise.metaTitle", { p: TP ?? "" })} — ${BRAND.name}`,
    description: t("site.preise.metaDesc", { a: TP ?? "", b: UP ?? "" }),
    alternates: { canonical: "/preise" },
    openGraph: {
      type: "website",
      url: "/preise",
      locale: OG_LOCALE[lang],
      siteName: BRAND.name,
      title: `${t("site.preise.ogTitle")} — ${BRAND.name}`,
      description: t("site.preise.ogDesc", { p: TP ?? "" }),
      images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }],
    },
  };
}

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${SITE_URL}/preise`,
  name: `Preise — ${BRAND.name}`,
  url: `${SITE_URL}/preise`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#app` },
};

/** Preise im neuen Stil (Stefan, 31.12.2026): Tarife, Rechner, Garantie, Rechenregeln, Abrechnung, Fragen. Alle Zahlen kommen aus lib/tarif.ts. */
export default async function PreisePage() {
  const { t, lang } = await getServerT();
  const x = ABRECHNUNG_TX[lang] ?? ABRECHNUNG_TX.de, w = GARANTIE_TEXT[lang] ?? GARANTIE_TEXT.de;
  const tx = (k: string, v: Record<string, string | number> = {}) => Object.entries(v).reduce((a, [b, c]) => a.split(`{${b}}`).join(String(c)), PREIS_TX[k][lang] ?? PREIS_TX[k].de);
  const titel = t("site.price.h2", { p: TP ?? "" }), punkt = titel.indexOf(". ") + 1;
  return (
    <Seite ld={jsonLd} ohneFacher>
      <Kopf h1={punkt ? titel.slice(0, punkt) : titel} grau={punkt ? titel.slice(punkt + 1) : undefined} satz={t("site.preise.heroText")} />
      <Preise />
      <Teil h={w.h.split(/(?<=\?) /)[0]} hell={w.h.split(/(?<=\?) /)[1]} p={`${w.p} ${euro(GARANTIE_EUR)} ${w.einmal}.`} grau>
        <Wunsch />
        <Mehr links={[["/garantie", w.mehr]]} />
      </Teil>
      <Teil h={tx("rH")}>
        <Karten karten={[
          { z: "team", h: tx("r1h"), p: tx("r1") },
          { z: "geld", h: tx("r2h", { n: STAFFEL_AB }), p: tx("r2", { n: STAFFEL_AB, a: euro(TEAM_STAFFEL_EUR), b: euro(ULTRA_STAFFEL_EUR) }) },
          { z: "kalender", h: tx("r3h"), p: tx("r3", { a: euro(einstieg("team")), b: euro(einstieg("ultra")), m: JAHR_BEZAHLTE_MONATE }) },
        ]} />
      </Teil>
      <Teil h={x.h} p={x.p} grau id="abrechnung">
        <div className={s.zwei}>
          <article><h3>{x.ch}</h3><ul>{x.cl.map((l) => <li key={l}><Haken /><span>{l}</span></li>)}</ul><p className={s.zahl}><span>{x.rech}, {x.fuer}, {x.netto}</span><b>{euro(monatspreis("team", 15))}</b></p></article>
          <article><h3>{x.th}</h3><ul>{x.tl.map((l) => <li key={l}><Haken /><span>{l}</span></li>)}</ul><p className={s.zahl}><span>{x.frei}</span><b>0 €</b></p></article>
        </div>
      </Teil>
      <Fragen h={x.fh} fragen={x.f} />
    </Seite>
  );
}
