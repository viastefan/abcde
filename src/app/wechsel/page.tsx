import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { getServerT } from "@/lib/i18n/server";
import { SITE_URL } from "@/lib/siteurl";
import { Karten, Kopf, Seite, Teil, seite as s } from "@/components/neu/Seite";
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
const MOVES = [
  { k: "employees", icon: "team" },
  { k: "sites", icon: "objekte" },
  { k: "schedule", icon: "kalender" },
  { k: "customers", icon: "vertrag" },
  { k: "tasks", icon: "aufgaben" },
  { k: "times", icon: "sanduhr" },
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
      <Teil h={t("site.wx.moves.h2")} p={t("site.wx.moves.text")} grau><Karten karten={MOVES.map((m) => ({ z: m.icon, h: t(`site.wx.moves.${m.k}.h`), p: t(`site.wx.moves.${m.k}.p`) }))} /></Teil>
      <Teil h={c} hell={c2 ? t("site.wx.check.h2").slice(c.length + 1) : undefined}>
        <p className={s.gross}>{t("site.wx.check.p1")} <span>{t("site.wx.check.p2")}</span></p>
      </Teil>
      <Teil h={t("site.wx.steps.h2")} grau><Karten karten={[1, 2, 3].map((n) => ({ z: ["chat", "wechsel", "team"][n - 1], h: t(`site.wx.steps.${n}.h`), p: t(`site.wx.steps.${n}.p`) }))} /></Teil>
      <Teil h={t("site.wx.honest.h2")}>
        <Karten karten={[1, 2, 3].map((n) => ({ z: ["daten", "formular", "sanduhr"][n - 1], h: t(`site.wx.honest.${n}.h`), p: t(`site.wx.honest.${n}.p`) }))} />
        <div className={`${s.mitte} ${s.tasten}`}><WechselTasten /></div>
      </Teil>
    </Seite>
  );
}
