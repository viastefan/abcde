import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { getServerT } from "@/lib/i18n/server";
import { SITE_URL } from "@/lib/siteurl";
import { Kopf, Seite, Teil, seite as s } from "@/components/neu/Seite";
import Mosaik, { type Stein } from "@/components/neu/Motive";
import Probe from "@/components/neu/Probe";
import Zwanzig from "@/components/neu/Zwanzig";
import Umzug from "@/components/neu/Umzug";
import WechselTasten from "./WechselTasten";

const OG_LOCALE = { de: "de_DE", en: "en_GB", pl: "pl_PL", ru: "ru_RU" } as const;

export async function generateMetadata(): Promise<Metadata> {
  const { t, lang } = await getServerT();
  return {
    title: `${t("site.wx.metaTitle")} — ${BRAND.name}`,
    description: t("site.wx.metaDesc"),
    alternates: { canonical: "/wechsel" },
    openGraph: {
      type: "website",
      url: "/wechsel",
      locale: OG_LOCALE[lang],
      siteName: BRAND.name,
      title: `${t("site.wx.metaTitle")} — ${BRAND.name}`,
      description: t("site.wx.metaDesc"),
      images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }],
    },
  };
}

/** Was mitkommt — die Arten des Import-Assistenten (ImportWizard.tsx). */
const MOVES: ({ k: string } & Omit<Stein, "h">)[] = [
  { k: "employees", m: "team", b: 3 },
  { k: "sites", m: "objekte", b: 3 },
  { k: "schedule", m: "monat" },
  { k: "customers", m: "akte" },
  { k: "tasks", m: "rundgang" },
  { k: "times", m: "schicht", b: 6, quer: true },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${SITE_URL}/wechsel`,
  name: `Zu ${BRAND.name} wechseln`,
  url: `${SITE_URL}/wechsel`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#app` },
};

/** Wechsel im neuen Stil (Stefan, 31.12.2026): der Umzug als Szene, was mitkommt, drei Schritte, was man vorher wissen sollte. */
export default async function WechselPage() {
  const { t } = await getServerT();
  const [h, h2] = t("site.wx.h1").split(/ (?=(?:zu|to|do|на|в) Stundello)/), [c, c2] = t("site.wx.check.h2").split(/(?<=,) /);
  return (
    <Seite ld={jsonLd}>
      <Kopf h1={h} grau={h2} satz={t("site.wx.lead")} mehr={<WechselTasten />}><Umzug /></Kopf>
      <Probe />
      <Teil h={t("site.wx.moves.h2")} p={t("site.wx.moves.text")} grau><Mosaik steine={MOVES.map(({ k, ...m }) => ({ ...m, h: t(`site.wx.moves.${k}.h`), p: t(`site.wx.moves.${k}.p`) }))} /></Teil>
      <Teil h={c} hell={c2 ? t("site.wx.check.h2").slice(c.length + 1) : undefined}>
        <Zwanzig><p>{t("site.wx.check.p1")} <span>{t("site.wx.check.p2")}</span></p></Zwanzig>
        <div className={s.spalten}>{[1, 2, 3].map((n) => <p key={n}><b>{t(`site.wx.steps.${n}.h`)}</b>{t(`site.wx.steps.${n}.p`)}</p>)}</div>
      </Teil>
      <Teil h={t("site.wx.honest.h2")} grau>
        <Mosaik steine={(["laden", "spalten", "rueckweg"] as const).map((m, i) => ({ m, h: t(`site.wx.honest.${i + 1}.h`), p: t(`site.wx.honest.${i + 1}.p`) }))} />
        <div className={`${s.mitte} ${s.tasten}`}><WechselTasten /></div>
      </Teil>
    </Seite>
  );
}
