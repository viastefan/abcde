import { type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import BrandLogo, { type BrandId } from "@/components/BrandLogo";
import { SFlach } from "@/components/Logo";
import { getServerT } from "@/lib/i18n/server";
import Gesichter, { gesicht } from "./Gesichter";
import KartenWahl from "./KartenWahl";
import SchichtKarte from "./SchichtKarte";
import s from "./motion.module.css";

/** Abschnitt 4: drei Karten mit laufenden Szenen, echte Teile der Desktop-App in Weiß und Grau. Seit 02.01.2027 in der Reihenfolge der Überschrift: Plan (das Gespräch), Schicht, Lohn (der Stundenzettel, der vorher im Nello-Kasten saß). Der Monatskalender ist raus (Stefan: „Kalender wird zu oft gezeigt"). Am Handy sind die drei ein Slider mit Punkten und Pfeilen darunter, der alle 5 Sekunden weitergeht (KartenWahl). Alles reines CSS (motion.module.css), läuft nur im Bild (Regie setzt data-laeuft) und steht bei reduzierter Bewegung im fertigen Zustand. */
const Haken = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.500 4.500L19 7.500" /></svg>;
/** Ein Monat in Stunden je Tag, zusammen 142,5 (wie im Spot „Lohn"). */
const STUNDEN = [7, 8, 8.5, 8, 7.5, 0, 0, 8, 7, 8, 6, 7.5, 0, 0, 8, 8, 7, 6.5, 8, 0, 0, 7, 8, 7.5, 0, 0, 0, 7, 0, 0, 0];
/** Ziffern auf Rollen, die an ihre Stelle laufen. */
const Rollen = ({ zahl }: { zahl: string }) => <>{[...zahl].map((z, i) => /\d/.test(z) ? <i key={i} className={s.rolle} style={{ "--z": Number(z), "--i": i } as CSSProperties}><u>{Array.from({ length: 10 }, (_, n) => <em key={n}>{n}</em>)}</u></i> : <span key={i}>{z === " " ? "\u00a0" : z}</span>)}</>;
const KI: [BrandId, string][] = [["claude", "#d97757"], ["openai", "#141414"], ["gemini", "#7d6bd6"], ["cursor", "#141414"]];

export default async function NeuKarten() {
  const { t } = await getServerT();
  const szene: Record<string, [string, ReactNode]> = {
    k2: ["/ki", <>
      <div className={s.gespraech}>
        <header>{KI.map(([id, f], i) => <i key={id} data-an={!i || undefined} style={{ "--f": f, "--n": i } as CSSProperties}><BrandLogo id={id} size={20} /></i>)}<span><SFlach />Stundello<u /></span></header>
        <p>{t("site.bt.a.q")}</p>
        <div className={s.karteAntwort}>
          <span><SFlach /><b>Stundello</b><small>{t("site.hb.plan")}</small><Haken /></span>
          <div><Gesichter wer={["Lena"]} size={34} /><em><b>Lena Beispiel</b><small>Praxis Dr. Sommer</small></em><time>06:00–08:00</time></div>
          <div><Gesichter wer={["Marco", "Anna"]} size={34} /><em><b>Marco, Anna</b><small>Büro am Stadtpark</small></em><time>08:00–12:00</time></div>
          <div><Gesichter wer={["Kerstin"]} size={34} /><em><b>Kerstin Beispiel</b><small>Kita Sonnenhof</small></em><time>14:00–17:00</time></div>
        </div>
      </div>
    </>],
    k1: ["/funktionen", <>
      <SchichtKarte seit={t("site.neu.app.seit")} beenden={t("site.neu.app.beenden")} ok={t("site.schutz.g.ok")} />
    </>],
    k4: ["/funktionen", <>
      <div className={s.lohn}>
        <header><i style={gesicht("Lena")} /><span><b>Lena Beispiel</b><small>{t("site.av2.zettel")} · {t("site.neu.z.monat")}</small></span></header>
        <div className={s.lohnStd}><b><Rollen zahl="142,5" /><span>&nbsp;h</span></b><div>{STUNDEN.map((h, i) => <i key={i} style={{ "--h": h / 8.5, "--i": i } as CSSProperties} />)}</div></div>
        <div className={s.lohnZeilen}>
          <p><span>{t("site.neu.z.lohn")}</span><b>22,30 €</b></p>
          <p data-sum><span>{t("site.neu.z.wert")}</span><b><Rollen zahl="3.177,75 €" /></b></p>
        </div>
        <p className={s.lohnStand}><span>{t("site.neu.z.offen")}</span><span><Haken />{t("site.neu.z.frei")}</span></p>
      </div>
    </>],
  };
  return (
    <section className={s.karten} aria-labelledby="neu-karten" data-motion suppressHydrationWarning>
      <h2 id="neu-karten">{t("site.neu.k.h1")}</h2>
      <KartenWahl namen={Object.keys(szene).map((k) => t(`site.neu.${k}.k`))} vor={t("site.neu.app.weiter")} zurueck={t("site.neu.app.zurueck")}>
        {Object.entries(szene).map(([k, [href, bild]]) => (
          <Link key={k} href={href} prefetch={false}>
            <h3>{t(`site.neu.${k}.t`)}</h3>
            <p>{t(`site.neu.${k}.p`)}</p>
            <div className={s.bild} aria-hidden><div>{bild}</div></div>
          </Link>
        ))}
      </KartenWahl>
    </section>
  );
}
