import { Fragment, type CSSProperties } from "react";
import { headers } from "next/headers";
import { AppleMark, PlayMark } from "@/components/StoreBadges";
import { APPSTORE_DA, APPSTORE_URL, PLAY_DA, PLAY_URL } from "@/lib/stores";
import Link from "next/link";
import BrandLogo, { BRAND_NAME, type BrandId } from "@/components/BrandLogo";
import HeroDownload from "@/components/HeroDownload";
import { getServerT } from "@/lib/i18n/server";
import NelloSeide from "./NelloSeide";
import Verwandlung from "./Verwandlung";
import Satz from "./Satz";
import s from "./neu.module.css";

const KI: BrandId[] = ["claude", "openai", "meta", "cursor", "gemini", "mcp"];
/** Farbe der Zeichen im Satz unter der Überschrift, wie auf der alten Startseite. */
const FARBE: Partial<Record<BrandId, string>> = { claude: "#d97757", openai: "#141414", meta: "#0866ff", cursor: "#141414", gemini: "#7d6bd6" };
/** Reihenfolge wie BILD in Verwandlung.tsx */
/** Texte der App im Fenster (NeuApp.tsx) */
const APP = ["suche", "heute", "gruss", "gruss2", "jetzt", "uhr", "frage", "frage2", "abbrechen", "starten", "laeuft", "pause", "weiter", "beenden", "beendet", "zurueck", "teamheute", "live", "fertig", "geplant", "einsatz", "gearbeitet", "lohn", "aufgaben", "a1", "a2", "a3", "alle", "praxis", "buero", "kita", "person", "status", "seit", "mit"] as const;
const ANSICHTEN = ["site.neu.alle", "site.hb.schicht", "site.hb.plan", "site.hb.team", "site.hb.objekte"] as const;

/** Erster und zweiter Abschnitt der neuen Startseite (beim Scrollen wird aus der Kugel das App-Fenster, siehe Verwandlung): Satz und Start links, Nello mit der App in der Mitte, rechts an seiner Rundung die Auswahl der Ansichten. Aufbau nach Stefans Vorlage (30.12.2026). Am Handy liegt der Text unter Nello auf einem Blatt aus Glas, die Auswahl entfällt dort. */
/* eslint-disable @next/next/no-img-element */
export default async function NeuHero() {
  const { t, locale } = await getServerT();
  // Zweite Taste am Handy: der Server kennt das Gerät schon, so steht sofort der richtige Laden da und nichts springt.
  const android = /android/i.test((await headers()).get("user-agent") ?? "");
  const laden = android ? { url: PLAY_URL, wort: PLAY_DA ? "site.hero.app.android.store" : "site.stores.bald.play" } : { url: APPSTORE_URL, wort: APPSTORE_DA ? "site.hero.app.ios.store" : "site.stores.bald.apple" };
  const saetze = [1, 6, 2, 3, 4, 5].map((i) => t(`site.neu.s${i}`)), zeilen = saetze.map((x) => x.split("|").length);
  const [vor, nach] = t("site.hero.with").split("{a}"), wer = KI.filter((k) => k in FARBE);
  const app = { ...Object.fromEntries(APP.map((k) => [k, t(`site.neu.app.${k}`)])), plan: t("site.hb.plan"), team: t("site.hb.team"), objekte: t("site.hb.objekte"), start: t("site.szene.schicht.btn"), post: t("tab.inbox"), zeiten: t("hub.times"), bereiche: t("nav.areas"), buero: t("hub.office"), wissen: t("section.learn"), rundgang: t("section.walk"), nachtragen: t("hub.nachtrag"), abwesend: t("nav.absences"), material: t("nav.material"), ki: t("nav.connectAi") };
  return (
    <Verwandlung aria={t("site.hb.aria")} app={app} locale={locale} titel={[t("site.neu.fenster.a"), t("site.neu.fenster.b")]} geraete={[t("site.neu.rechner"), t("site.neu.f.handy")]}>
    <section className={s.hero} style={{ "--frei": Math.max(...zeilen) - zeilen[0] } as CSSProperties}>
      <div className={s.mitte}>
        <div className={s.links}>
          <Satz saetze={saetze} />
          <p>
            {(() => { const m = vor.match(/^(.*?Stundello\S*)(.*)$/); return m ? <>{m[1]}<img className={s.appzeichen} src="/icons/icon-192.png?v=101" alt="" width={20} height={20} />{m[2]}</> : vor; })()}<span className={s.imsatz} aria-hidden><NelloSeide size={34} /></span>{nach}{" "}
            {wer.map((id, i) => <Fragment key={id}><span className={s.ki} style={{ "--f": FARBE[id] } as CSSProperties}><BrandLogo id={id} size={19} />{BRAND_NAME[id]}{i < wer.length - 2 ? "," : i === wer.length - 1 ? "." : ""}</span>{i === wer.length - 2 ? ` ${t("site.hero.oder")}` : null}{" "}</Fragment>)}
          </p>
          <div className={s.tasten} data-neu-tasten>
            <Link prefetch={false} href="/register?von=start" className={s.start}>{t("site.cta.start")}</Link>
            <HeroDownload className={s.zweite} />
            <Link prefetch={false} href={laden.url} className={`${s.zweite} ${s.laden}`}>{android ? <PlayMark size={15} /> : <AppleMark size={16} />}{t(laden.wort)}</Link>
          </div>
        </div>
        <div className={s.kreis}>
        <div className={s.kugel} data-kugel aria-hidden>{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} data-tropfen />)}</div>
        </div>
      </div>

      <ul className={s.reihe} aria-label={t("site.neu.verbindet")}>
        <li className={s.wort}>{t("site.neu.verbindet")}</li>
        {KI.map((id) => <li key={id}><BrandLogo id={id} size={19} />{BRAND_NAME[id]}</li>)}
      </ul>
    </section>
    </Verwandlung>
  );
}
