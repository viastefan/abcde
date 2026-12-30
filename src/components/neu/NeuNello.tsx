import { getServerT } from "@/lib/i18n/server";
import NelloHoeren from "./NelloHoeren";
import NelloSeide from "./NelloSeide";
import s from "./abschnitte.module.css";

/** „Hallo, ich bin Nello." von der alten Startseite (SiteAven), im neuen Aussehen. Texte und Beispieldaten sind dieselben. */
const KI = ["/connectors/claude-glyph.png", "/connectors/chatgpt.svg", "/connectors/gemini.svg", "/connectors/meta.svg"];
const PLAN = [["06:00", "Praxis Dr. Sommer", "Lena"], ["08:00", "Büro am Stadtpark", "Marco"], ["14:00", "Kita Sonnenhof", "Kerstin"]];
const Haken = () => <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path pathLength={1} d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>;
/* eslint-disable @next/next/no-img-element */
const Ki = ({ n }: { n: number }) => <>{KI.slice(0, n).map((src) => <span key={src} className={s.kachel}><img src={src} alt="" width={26} height={26} /></span>)}</>;

export default async function NeuNello() {
  const { t } = await getServerT();
  return (
    <section className={s.nello} aria-labelledby="neu-hallo">
      <header><div><h2 id="neu-hallo">{t("site.aven.h1")}</h2><p>{t("site.av2.sub")}</p></div><NelloHoeren /></header>
      <div className={s.gross}>
        <h3>{t("site.av2.g.t")}</h3>
        <p>{t("site.av2.g.p")}</p>
        <div className={s.buehne} aria-hidden>
          <div className={s.kis}><Ki n={3} /></div>
          <div className={s.plan}>
            <b>{t("site.hb.plan")}</b>
            {PLAN.map(([z, o, p]) => <div key={z}><time>{z}</time><span><strong>{o}</strong><small>{p}</small></span></div>)}
          </div>
          <div className={s.chat}>
            <div><NelloSeide size={36} /><b>Nello</b></div>
            <p className={s.ich}>{t("site.bt.a.q")}</p>
            <i className={s.denkt}><NelloSeide size={22} /><u /><u /><u /></i>
            <p>{t("site.bt.a.a")}</p>
            <small>{t("site.av2.ok")}</small>
          </div>
          <div className={s.zettel}><small>{t("site.av2.zettel")}</small><b>142,5 h</b><span>{t("site.av2.bereit")}</span></div>
        </div>
      </div>
      <div className={s.drei}>
        <article><h3>{t("site.av2.s1.t")}</h3><p>{t("site.av2.s1.p")}</p><div className={s.b1} aria-hidden><span className={s.eingabe}><NelloSeide size={28} /><em>{t("site.av2.s1.ex")}</em><u /></span><span className={s.schicht}><i>AB</i><b>Büro am Stadtpark</b><time>06–10</time><Haken /></span></div></article>
        <article><h3>{t("site.av2.s2.t")}</h3><p>{t("site.av2.s2.p")}</p><div className={s.b2} aria-hidden><span className={s.bahn}>{KI.slice(0, 2).map((src) => <i key={src}><img src={src} alt="" /></i>)}</span><span className={s.bahn}>{KI.slice(2).map((src) => <i key={src}><img src={src} alt="" /></i>)}</span><img src="/icons/icon-192.png?v=101" alt="" /></div></article>
        <article><h3>{t("site.av2.s3.t")}</h3><p>{t("site.av2.s3.p")}</p><div className={s.b3} aria-hidden><span className={s.ja}><b>{t("site.av2.s3.q")}</b><small>Büro am Stadtpark · 06–10</small><em><span>{t("site.av2.s3.ja")}</span><Haken /></em><em>{t("site.av2.s3.nein")}</em></span></div></article>
      </div>
    </section>
  );
}
