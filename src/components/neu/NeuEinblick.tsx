import { getServerT } from "@/lib/i18n/server";
import Einblick from "./Einblick";
import { TEXTE } from "./spots/texte";
import s from "./einblick.module.css";

/** Texte der App im Fenster (NeuApp.tsx) */
const APP = ["suche", "heute", "gruss", "gruss2", "jetzt", "uhr", "frage", "frage2", "abbrechen", "starten", "laeuft", "pause", "weiter", "beenden", "beendet", "zurueck", "teamheute", "live", "fertig", "geplant", "einsatz", "gearbeitet", "lohn", "aufgaben", "a1", "a2", "a3", "alle", "praxis", "buero", "kita", "person", "status", "seit", "mit"] as const;

/**
 * Zweiter Abschnitt der Startseite (Stefan, 31.12.2026, nachts, Vorlage raylight.app „One canvas"): Überschrift in zwei Tönen, darunter Reiter, darunter die App groß in einem Rahmen, so breit wie alle Abschnitte.
 * Er steht für sich und hängt nicht mehr am Scrollen („ohne diesen Scroll-Effekt mit dem Tropfen"). Die Tropfen gehören nur noch zum Kopf (TropfenKopf.tsx).
 */
export default async function NeuEinblick() {
  const { t, locale, lang } = await getServerT(), w = TEXTE[lang] ?? TEXTE.de;
  const app = { ...Object.fromEntries(APP.map((k) => [k, t(`site.neu.app.${k}`)])), plan: t("site.hb.plan"), team: t("site.hb.team"), objekte: t("site.hb.objekte"), start: t("site.szene.schicht.btn"), post: t("tab.inbox"), zeiten: t("hub.times"), bereiche: t("nav.areas"), buero: t("hub.office"), wissen: t("section.learn"), rundgang: t("section.walk"), nachtragen: t("hub.nachtrag"), abwesend: t("nav.absences"), material: t("nav.material"), ki: t("nav.connectAi"), frag: t("avd.ask"), offen: t("bst.nobody"), einteilen: t("cal.assign"), nfrage: w.frage, nschaut: w.schaut, nfrei: w.ja, erledigt: w.erledigt, gestartet: w.gestartet, lena: w.lena, zeit: w.zeit };
  return (
    <section className={s.block} aria-labelledby="neu-einblick">
      <h2 id="neu-einblick">{t("site.neu.fenster.a")}<br /><span>{t("site.neu.fenster.b")}</span></h2>
      <Einblick t={app} locale={locale} aria={t("site.hb.aria")} wahl={t("site.hb.geraet")} reiter={[t("site.neu.app.heute"), t("site.hb.plan"), t("site.hb.team"), t("site.hb.objekte"), t("site.neu.f.handy")]} />
    </section>
  );
}
