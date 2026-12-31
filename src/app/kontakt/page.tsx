import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { getServerT } from "@/lib/i18n/server";
import { SITE_URL } from "@/lib/siteurl";
import { Kopf, Mehr, Seite, Teil } from "@/components/neu/Seite";
import Mosaik, { type Stein } from "@/components/neu/Motive";
import Kontakt from "@/components/neu/Kontakt";

const OG_LOCALE = { de: "de_DE", en: "en_GB", pl: "pl_PL", ru: "ru_RU" } as const;

export async function generateMetadata(): Promise<Metadata> {
  const { t, lang } = await getServerT();
  return {
    title: `${t("site.kontakt.metaTitle")} — ${BRAND.name}`,
    description: t("site.kontakt.metaDesc"),
    alternates: { canonical: "/kontakt" },
    openGraph: {
      type: "website",
      url: "/kontakt",
      locale: OG_LOCALE[lang],
      siteName: BRAND.name,
      title: `${t("site.kontakt.metaTitle")} — ${BRAND.name}`,
      description: t("site.kontakt.ogDesc"),
      images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }],
    },
  };
}

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "ContactPage",
  "@id": `${SITE_URL}/kontakt`,
  name: `Kontakt — ${BRAND.name}`,
  url: `${SITE_URL}/kontakt`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#organization` },
};

/** Was nach der Anfrage passiert (Stefan, 31.12.2026: „andere Sachen verbessern, auch attraktiver machen"). Überschrift, grauer Teil, dann je Karte Titel und Satz. */
const NACHHER: Record<string, string[]> = {
  de: ["So geht es weiter.", "Meist noch am selben Werktag.", "Wir lesen selbst", "Deine Anfrage landet direkt bei Stefan und Ramon, ohne Callcenter.", "Zwanzig Minuten am Bildschirm", "Wir zeigen dir Stundello an deinem Alltag und beantworten jede Frage.", "Deine ersten Objekte stehen", "Beim Wechsel-Check legen wir sie gemeinsam mit dir an. Kostenlos."],
  en: ["What happens next.", "Usually the same working day.", "We read it ourselves", "Your request goes straight to Stefan and Ramon, no call centre.", "Twenty minutes on screen", "We show you Stundello using your own day and answer every question.", "Your first sites are set up", "In the switch check we create them together with you. Free of charge."],
  ru: ["Что дальше.", "Обычно в тот же рабочий день.", "Читаем сами", "Ваш запрос попадает прямо к Штефану и Рамону, без колл-центра.", "Двадцать минут на экране", "Покажем Stundello на примере вашего дня и ответим на все вопросы.", "Первые объекты готовы", "При проверке перехода мы создадим их вместе с вами. Бесплатно."],
  pl: ["Co dalej.", "Zwykle jeszcze tego samego dnia roboczego.", "Czytamy sami", "Twoje zapytanie trafia prosto do Stefana i Ramona, bez call center.", "Dwadzieścia minut na ekranie", "Pokazujemy Stundello na przykładzie Twojego dnia i odpowiadamy na każde pytanie.", "Pierwsze obiekty gotowe", "Podczas sprawdzenia zmiany zakładamy je razem z Tobą. Bezpłatnie."],
};

/** Kontakt als richtige Seite im neuen Stil (Stefan, 31.12.2026). Links auf /kontakt öffnen auf der Website weiter das Fenster „Anfrage“; wer die Adresse direkt aufruft, bekommt das Formular hier. */
export default async function KontaktPage() {
  const { t, lang } = await getServerT(), w = NACHHER[lang] ?? NACHHER.de;
  return (
    <Seite ld={jsonLd}>
      <Kopf h1={t("site.kontakt.h1")} satz={t("site.kontakt.text")}><Kontakt /></Kopf>
      <Teil h={w[0]} hell={w[1]} grau>
        <Mosaik steine={(["eingang", "termin", "startklar"] as Stein["m"][]).map((m, i) => ({ m, h: w[2 + i * 2], p: w[3 + i * 2] }))} />
        <Mehr links={[["/sicherheit", t("site.kontakt.f3.link")], ["/faq", t("site.nav.faq")], ["/docs", t("site.nav.docs")]]} />
      </Teil>
    </Seite>
  );
}
