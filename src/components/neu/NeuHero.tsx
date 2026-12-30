import Link from "next/link";
import BrandLogo, { BRAND_NAME, type BrandId } from "@/components/BrandLogo";
import { getServerT } from "@/lib/i18n/server";
import Verwandlung from "./Verwandlung";
import Satz from "./Satz";
import s from "./neu.module.css";

const KI: BrandId[] = ["claude", "openai", "meta", "cursor", "gemini", "mcp"];
/** Reihenfolge wie BILD in Verwandlung.tsx */
const ANSICHTEN = ["site.neu.alle", "site.hb.schicht", "site.hb.plan", "site.hb.team", "site.hb.objekte"] as const;

/** Erster und zweiter Abschnitt der neuen Startseite (beim Scrollen wird aus der Kugel das App-Fenster, siehe Verwandlung): Satz und Start links, Nello mit der App in der Mitte, rechts an seiner Rundung die Auswahl der Ansichten. Aufbau nach Stefans Vorlage (30.12.2026). */
export default async function NeuHero() {
  const { t } = await getServerT();
  return (
    <Verwandlung titel={t("site.hb.schicht")} aria={t("site.hb.aria")}>
    <section className={s.hero}>
      <div className={s.mitte}>
        <div className={s.links}>
          <Satz saetze={[1, 2, 3, 4, 5].map((i) => t(`site.neu.s${i}`))} />
          <p>{t("site.neu.p1")}<br />{t("site.neu.p2")}</p>
          <div className={s.tasten}>
            <Link prefetch={false} href="/register?von=neu" className={s.start}>{t("site.cta.start")}</Link>
            <Link prefetch={false} href="/funktionen" className={s.zweite}>{t("site.neu.mehr")}</Link>
          </div>
        </div>
        <div className={s.kugel} data-kugel aria-hidden />
        <div className={s.wahl} role="group" aria-label={t("site.hb.geraet")}>
          {ANSICHTEN.map((k, i) => <button key={k} type="button" data-wahl aria-pressed={i === 0}>{t(k)}</button>)}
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
