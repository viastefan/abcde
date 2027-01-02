import { getServerT } from "@/lib/i18n/server";
import Grafik from "./Grafiken";
import KartenWahl from "./KartenWahl";
import KiOrbit from "./KiOrbit";
import NelloKasten from "./NelloKasten";
import NelloHoeren from "./NelloHoeren";
import NelloSeide from "./NelloSeide";
import s from "./abschnitte.module.css";

/** „Hallo, ich bin Nello." von der alten Startseite (SiteAven), im neuen Aussehen. Texte und Beispieldaten sind dieselben. */
const Haken = () => <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path pathLength={1} d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>;

export default async function NeuNello() {
  const { t } = await getServerT();
  return (
    <section className={s.nello} aria-labelledby="neu-hallo">
      <header><div><h2 id="neu-hallo">{t("site.aven.h1")}</h2><p>{t("site.av2.sub")}</p></div><NelloHoeren /></header>
      <div className={s.gross}>
        <h3>{t("site.av2.g.t")}</h3>
        <p>{t("site.av2.g.p")}</p>
        <NelloKasten />
      </div>
      <div className={s.drei}><KartenWahl namen={["s1", "s2", "s3"].map((k) => t(`site.av2.${k}.t`))} vor={t("site.neu.app.weiter")} zurueck={t("site.neu.app.zurueck")}>
        <article><h3>{t("site.av2.s1.t")}</h3><p>{t("site.av2.s1.p")}</p><div aria-hidden><Grafik n="plan" /></div></article>
        <article><h3>{t("site.av2.s2.t")}</h3><p>{t("site.av2.s2.p")}</p><div aria-hidden><KiOrbit /></div></article>
        <article><h3>{t("site.av2.s3.t")}</h3><p>{t("site.av2.s3.p")}</p><div aria-hidden><Grafik n="frage" /></div></article>
      </KartenWahl></div>
    </section>
  );
}
