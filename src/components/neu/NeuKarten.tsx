import SiteIcon from "@/components/site/SiteIcon";
import { type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import BrandLogo, { type BrandId } from "@/components/BrandLogo";
import { SFlach } from "@/components/Logo";
import { getServerT } from "@/lib/i18n/server";
import GlasNadel from "./GlasNadel";
import NelloSeide from "./NelloSeide";
import s from "./motion.module.css";

/** Abschnitt 4: drei Karten mit laufenden Szenen. Seit 30.12.2026, abends, sind es echte Teile der neuen Desktop-App in Weiß und Grau (Stefan: „realer", „die Teile von der Desktop-App auf die Seite"), nicht mehr gemalte Grafiken: die Schichtkarte, der Monatsplan, ein Gespräch über den Konnektor. Alles reines CSS (motion.module.css), läuft nur im Bild (Regie setzt data-laeuft) und steht bei reduzierter Bewegung im fertigen Zustand. */
const Haken = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.500 4.500L19 7.500" /></svg>;
const Zeiger = ({ className }: { className: string }) => <svg className={className} viewBox="0 0 24 24"><path d="M4 3l7 18 2.5-7.500L21 11z" fill="#141414" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" /></svg>;
/** Dezember wie im Plan der iPhone-App: Haken für erledigte Tage, heute in Blau, darunter wer kommt (Kürzel der Beispielnamen). AB trägt Nello ein. */
const TAGE: [number, string[]?][] = [...[14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27].map((d): [number] => [d]), [28, ["MB", "KB"]], [29, ["MB", "AB"]], [30, ["KB", "AB"]], [31, ["LB", "AB"]]];
const RUHE = [19, 20, 25, 26, 27];
const KI: [BrandId, string][] = [["claude", "#d97757"], ["openai", "#141414"], ["gemini", "#7d6bd6"], ["cursor", "#141414"]];

const ZEICHEN = ["uhr", "kalender", "zauber"];

export default async function NeuKarten() {
  const { t, locale } = await getServerT();
  const monat = new Date(Date.UTC(2026, 11, 28)).toLocaleDateString(locale, { month: "long", timeZone: "UTC" }).replace(/^./, (c) => c.toUpperCase());
  const tage = [0, 1, 2, 3, 4, 5, 6].map((i) => new Date(Date.UTC(2026, 11, 28 + i)).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" }).replace(".", ""));
  const heute = new Date(Date.UTC(2026, 11, 28)).toLocaleDateString(locale, { day: "numeric", month: "long", timeZone: "UTC" });
  /* eslint-disable @next/next/no-img-element */
  const szene: Record<string, [string, ReactNode]> = {
    k1: ["/funktionen", <>
      <div className={s.blatt}>
        <small>{t("site.neu.app.heute")}, {heute}</small>
        <span className={s.raum}><img src="/media/neu/app/raum-empfang.webp?v=2" alt="" loading="lazy" draggable={false} /><span className={s.ortchip}><GlasNadel />{t("site.schutz.g.ok")}</span></span>
        <strong>Praxis Dr. Sommer</strong>
        <p><span className={s.marke}><i />{t("site.neu.app.laeuft")}</span><b className={s.zeit}>00<em>:</em><u /><em>:</em><u /></b><span className={s.pausechip}>{t("site.schutz.g.pause")}<b>0:30</b></span></p>
        <span className={s.taste}><span>{t("site.szene.schicht.btn")}</span><Haken /></span>
      </div>
      <Zeiger className={s.z1} />
    </>],
    k2: ["/ki", <>
      <div className={s.monat}>
        <header><b>{monat}</b><em>2026</em>{["M7.5 2.5 4 6l3.5 3.5", "M4.5 2.5 8 6 4.5 9.5"].map((d) => <i key={d}><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg></i>)}</header>
        <div>
          {tage.map((d) => <small key={d}>{d}</small>)}
          {TAGE.map(([d, wer], i) => <u key={d} data-heute={d === 28 || undefined} data-frei={d === 25 || d === 26 || undefined}>{d}{wer ? <span>{wer.map((k) => <b key={k} data-neu={k === "AB" || undefined} style={{ "--i": i } as CSSProperties}>{k}</b>)}</span> : d < 28 && !RUHE.includes(d) ? <Haken /> : null}</u>)}
        </div>
      </div>
    </>],
    k3: ["/konnektoren", <>
      <div className={s.chat}>
        <header>{KI.map(([id, f], i) => <i key={id} style={{ "--f": f, "--i": i } as CSSProperties}><BrandLogo id={id} size={18} /></i>)}<span><SFlach />Stundello<u /></span></header>
        <p className={s.ich}>{t("site.bt.a.q")}</p>
        <span className={s.werkzeug}><NelloSeide size={22} /><b>Nello</b><Haken /></span>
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
      <h2 id="neu-karten">{t("site.neu.k.h1")}</h2>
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
