import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import BrandLogo, { type BrandId } from "@/components/BrandLogo";
import { getServerT } from "@/lib/i18n/server";
import GlasNadel from "./GlasNadel";
import NelloSeide from "./NelloSeide";
import s from "./motion.module.css";

/** Abschnitt 4: drei Karten mit laufenden Szenen (Stefan, 30.12.2026: „echte Grafiken Motion Designs"). Alles reines CSS (motion.module.css), läuft nur im Bild (Regie setzt data-laeuft) und steht bei reduzierter Bewegung im fertigen Zustand. */
const Haken = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.500l4.500 4.500L19 7.500" /></svg>;
const Zeiger = ({ className }: { className: string }) => <svg className={className} viewBox="0 0 24 24"><path d="M4 3l7 18 2.500-7.500L21 11z" fill="#141414" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" /></svg>;
/** Spalte, Zeile, Länge, Farbe, Auftritt: die Schichten im Wochenplan */
/** Beispielnamen wie überall auf der Website */
const SCHICHTEN: [number, number, number, string, number, string][] = [[1, 1, 2, "h", 0, "Lena"], [3, 1, 3, "d", 1, "Marco"], [2, 2, 2, "r", 2, "Kerstin"], [5, 2, 1, "h", 3, "Petra"], [1, 3, 1, "d", 4, "Marco"], [4, 4, 2, "r", 5, "Lena"]];
const KI: [BrandId, string][] = [["claude", "#d97757"], ["openai", "#141414"], ["gemini", "#7d6bd6"], ["cursor", "#141414"]];

export default async function NeuKarten() {
  const { t, locale } = await getServerT();
  const tage = [0, 1, 2, 3, 4].map((i) => new Date(Date.UTC(2026, 11, 28 + i)).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" }).replace(".", ""));
  const szene: Record<string, [string, ReactNode]> = {
    k1: ["/funktionen", <>
      <div className={s.uhr}>
        <i />
        <svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="86" /><circle cx="100" cy="100" r="86" pathLength="100" /><circle cx="100" cy="100" r="86" pathLength="100" /></svg>
        <b><u /><em>:</em><u /></b><small>{t("site.schutz.g.zeit")}</small>
      </div>
      <span className={s.ortchip}><GlasNadel />{t("site.schutz.g.ok")}</span>
      <span className={s.pausechip}><i />{t("site.schutz.g.pause")}<b>0:30</b></span>
      <span className={s.taste}><span>{t("site.szene.schicht.btn")}</span><Haken /></span>
      <Zeiger className={s.z1} />
    </>],
    k2: ["/ki", <>
      <div className={s.woche}>
        <header>{tage.map((d, i) => <span key={d}>{d}<b>{[28, 29, 30, 31, 1][i]}</b></span>)}</header>
        <div>
          {SCHICHTEN.map(([sp, z, l, f, n, wer]) => <i key={n} data-f={f} style={{ gridArea: `${z} / ${sp} / auto / span ${l}`, "--n": n } as CSSProperties}><u>{wer[0]}</u>{l > 1 && wer}</i>)}
          <i data-f="neu" style={{ gridArea: "3 / 3 / auto / span 2" }}><u>A</u><b>Anna</b> 06–10</i>
        </div>
      </div>
      <span className={s.satz}><NelloSeide size={30} ruhe={0.8} /><em>{t("site.av2.s1.ex")}</em><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M6 11l6-6 6 6" /></svg></i></span>
      <Zeiger className={s.z2} />
    </>],
    k3: ["/konnektoren", <>
      <svg className={s.bahn} viewBox="0 0 400 400"><circle cx="200" cy="200" r="142" /><circle cx="200" cy="200" r="98" /><circle cx="200" cy="200" r="142" pathLength="100" /><circle cx="200" cy="200" r="98" pathLength="100" /></svg>
      <div className={s.kreis}>
        {KI.map(([id, f], i) => <span key={id} style={{ "--w": `${i * 90 - 45}deg`, "--f": f } as CSSProperties}><i><BrandLogo id={id} size={34} /></i></span>)}
      </div>
      <div className={s.kern}><NelloSeide size={190} ruhe={0.55} /></div>
    </>],
  };
  return (
    <section className={s.karten} aria-labelledby="neu-karten" data-motion>
      <h2 id="neu-karten">{t("site.neu.k.h1")}<br /><span>{t("site.neu.k.h2")}</span></h2>
      <div>
        {Object.entries(szene).map(([k, [href, bild]]) => (
          <Link key={k} href={href} prefetch={false} className={s[k]}>
            <div className={s.bild} aria-hidden><div>{bild}</div></div>
            <h3>{t(`site.neu.${k}.t`)}</h3>
            <p><b>{t(`site.neu.${k}.b`)}</b>{t(`site.neu.${k}.p`)}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
