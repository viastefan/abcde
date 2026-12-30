import SiteIcon from "@/components/site/SiteIcon";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import BrandLogo, { type BrandId } from "@/components/BrandLogo";
import { SFlach } from "@/components/Logo";
import { getServerT } from "@/lib/i18n/server";
import GlasNadel from "./GlasNadel";
import NelloSeide from "./NelloSeide";
import s from "./motion.module.css";

/** Abschnitt 4: drei Karten mit laufenden Szenen. Seit 30.12.2026, abends, sind es echte Teile der neuen Desktop-App in Weiß und Grau (Stefan: „realer", „die Teile von der Desktop-App auf die Seite"), nicht mehr gemalte Grafiken: die Schichtkarte, der Wochenplan, ein Gespräch über den Konnektor. Alles reines CSS (motion.module.css), läuft nur im Bild (Regie setzt data-laeuft) und steht bei reduzierter Bewegung im fertigen Zustand. */
const Haken = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.500l4.500 4.500L19 7.500" /></svg>;
const Zeiger = ({ className }: { className: string }) => <svg className={className} viewBox="0 0 24 24"><path d="M4 3l7 18 2.500-7.500L21 11z" fill="#141414" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" /></svg>;
/** Der Plan wie im App-Fenster oben: Kürzel der Beispielnamen, je Tag die Zeit oder leer. Annas Zeile füllt Nello. */
const PLAN: [string, (string | 0)[]][] = [["MB", ["11–15", "11–15", "11–15", "11–15", "11–15"]], ["KB", ["07–10", 0, "07–10", 0, "07–10"]], ["AB", [0, 0, 0, 0, 0]], ["LB", ["15–17", "15–17", "15–17", "15–17", 0]]];
const KI: [BrandId, string][] = [["claude", "#d97757"], ["openai", "#141414"], ["gemini", "#7d6bd6"], ["cursor", "#141414"]];

const ZEICHEN = ["uhr", "kalender", "zauber"];

export default async function NeuKarten() {
  const { t, locale } = await getServerT();
  const tage = [0, 1, 2, 3, 4].map((i) => new Date(Date.UTC(2026, 11, 28 + i)).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" }).replace(".", ""));
  const heute = new Date(Date.UTC(2026, 11, 28)).toLocaleDateString(locale, { day: "numeric", month: "long", timeZone: "UTC" });
  /* eslint-disable @next/next/no-img-element */
  const szene: Record<string, [string, ReactNode]> = {
    k1: ["/funktionen", <>
      <div className={s.blatt}>
        <small>{t("site.neu.app.heute")}, {heute}</small>
        <span className={s.raum}><img src="/media/neu/app/raum-praxis.webp" alt="" loading="lazy" draggable={false} /><span className={s.ortchip}><GlasNadel />{t("site.schutz.g.ok")}</span></span>
        <strong>Praxis Dr. Sommer</strong>
        <p><span className={s.marke}><i />{t("site.neu.app.laeuft")}</span><b className={s.zeit}>00<em>:</em><u /><em>:</em><u /></b><span className={s.pausechip}>{t("site.schutz.g.pause")}<b>0:30</b></span></p>
        <span className={s.taste}><span>{t("site.szene.schicht.btn")}</span><Haken /></span>
      </div>
      <Zeiger className={s.z1} />
    </>],
    k2: ["/ki", <>
      <div className={s.woche}>
        <header><span />{tage.map((d, i) => <span key={d} data-heute={i === 0 || undefined}>{d}<b>{[28, 29, 30, 31, 1][i]}</b></span>)}</header>
        <div>
          {PLAN.map(([wer, zeiten], z) => <Fragment key={wer}>
            <u style={{ gridArea: `${z + 1} / 1` }}>{wer}</u>
            {zeiten.map((zeit, i) => <i key={i} data-f={zeit ? "da" : "leer"} style={{ gridArea: `${z + 1} / ${i + 2}`, "--n": z * 2 + i } as CSSProperties}>{zeit || "+"}</i>)}
          </Fragment>)}
          <i data-f="neu" style={{ gridArea: "3 / 3" }}>06–10</i>
        </div>
      </div>
      <span className={s.satz}><NelloSeide size={30} ruhe={0.8} /><em>{t("site.av2.s1.ex")}</em><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M6 11l6-6 6 6" /></svg></i></span>
      <Zeiger className={s.z2} />
    </>],
    k3: ["/konnektoren", <>
      <div className={s.chat}>
        <header>{KI.map(([id, f], i) => <i key={id} style={{ "--f": f, "--i": i } as CSSProperties}><BrandLogo id={id} size={18} /></i>)}<span><SFlach />Stundello<u /></span></header>
        <p className={s.ich}>{t("site.bt.a.q")}</p>
        <span className={s.werkzeug}><SFlach /><b>Stundello</b><Haken /></span>
        <div className={s.antwort}>
          <p>{t("site.bt.a.a")}</p>
          <span className={s.zeile}><u>LB</u><span><b>Lena Beispiel</b><small>Praxis Dr. Sommer</small></span><time>06:00–08:00</time></span>
          <small>{t("site.av2.ok")}</small>
        </div>
      </div>
    </>],
  };
  return (
    <section className={s.karten} aria-labelledby="neu-karten" data-motion>
      <h2 id="neu-karten">{t("site.neu.k.h1")}<br /><span>{t("site.neu.k.h2")}</span></h2>
      <div>
        {Object.entries(szene).map(([k, [href, bild]], n) => (
          <Link key={k} href={href} prefetch={false} className={s[k]}>
            <small><i><SiteIcon name={ZEICHEN[n]} size={20} /></i>{t(`site.neu.${k}.b`)}</small>
            <h3>{t(`site.neu.${k}.t`)}</h3>
            <p>{t(`site.neu.${k}.p`)}</p>
            <div className={s.bild} aria-hidden><div>{bild}</div></div>
          </Link>
        ))}
      </div>
    </section>
  );
}
