import { type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import BrandLogo, { type BrandId } from "@/components/BrandLogo";
import { SFlach } from "@/components/Logo";
import { getServerT } from "@/lib/i18n/server";
import Gesichter, { gesicht } from "./Gesichter";
import SchichtKarte from "./SchichtKarte";
import s from "./motion.module.css";

/** Abschnitt 4: drei Karten mit laufenden Szenen. Seit 30.12.2026, abends, sind es echte Teile der neuen Desktop-App in Weiß und Grau (Stefan: „realer", „die Teile von der Desktop-App auf die Seite"), nicht mehr gemalte Grafiken: die Schichtkarte, der Monatsplan, ein Gespräch über den Konnektor. Alles reines CSS (motion.module.css), läuft nur im Bild (Regie setzt data-laeuft) und steht bei reduzierter Bewegung im fertigen Zustand. */
const Haken = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.500 4.500L19 7.500" /></svg>;
/** Dezember wie im Plan der iPhone-App: Haken für erledigte Tage, heute in Blau, darunter wer kommt (runde Profilbilder). Anna trägt Nello ein. */
const TAGE: [number, string[]?][] = [...[21, 22, 23, 24, 25, 26, 27].map((d): [number] => [d]), [28, ["Marco", "Kerstin"]], [29, ["Marco", "Anna"]], [30, ["Kerstin", "Anna"]], [31, ["Lena", "Anna"]], [1], [2], [3], [4, ["Lena"]], [5, ["Marco"]], [6], [7, ["Kerstin"]], [8], [9], [10], [11], [12], [13], [14], [15], [16], [17]];
const RUHE = [19, 20, 25, 26, 27];
const KI: [BrandId, string][] = [["claude", "#d97757"], ["openai", "#141414"], ["gemini", "#7d6bd6"], ["cursor", "#141414"]];

export default async function NeuKarten() {
  const { t, locale } = await getServerT();
  const monat = new Date(Date.UTC(2026, 11, 28)).toLocaleDateString(locale, { month: "long", timeZone: "UTC" }).replace(/^./, (c) => c.toUpperCase());
  const tage = [0, 1, 2, 3, 4, 5, 6].map((i) => new Date(Date.UTC(2026, 11, 28 + i)).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" }).replace(".", ""));
  const szene: Record<string, [string, ReactNode]> = {
    k1: ["/funktionen", <>
      <SchichtKarte seit={t("site.neu.app.seit")} beenden={t("site.neu.app.beenden")} ok={t("site.schutz.g.ok")} />
    </>],
    k2: ["/ki", <>
      <div className={s.monat}>
        <header><b>{monat}</b><em>2026</em>{["M7.5 2.5 4 6l3.5 3.5", "M4.5 2.5 8 6 4.5 9.5"].map((d) => <i key={d}><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg></i>)}</header>
        <div>
          {tage.map((d) => <small key={d}>{d}</small>)}
          {TAGE.map(([d, wer], i) => <u key={d} data-heute={d === 28 || undefined} data-frei={(d > 20 ? d === 25 || d === 26 : d === 1 || d === 6) || undefined} data-spaeter={(i > 10) || undefined}>{d}{wer ? <span>{wer.map((k) => <b key={k} data-neu={k === "Anna" || undefined} style={{ "--i": i, ...gesicht(k) } as CSSProperties} />)}</span> : i < 7 && !RUHE.includes(d) ? <Haken /> : null}</u>)}
        </div>
      </div>
    </>],
    k3: ["/konnektoren", <>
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
  };
  return (
    <section className={s.karten} aria-labelledby="neu-karten" data-motion suppressHydrationWarning>
      <h2 id="neu-karten">{t("site.neu.k.h1")}</h2>
      <div>
        {Object.entries(szene).map(([k, [href, bild]]) => (
          <Link key={k} href={href} prefetch={false}>
            <h3>{t(`site.neu.${k}.t`)}</h3>
            <p>{t(`site.neu.${k}.p`)}</p>
            <div className={s.bild} aria-hidden><div>{bild}</div></div>
          </Link>
        ))}
      </div>
    </section>
  );
}
