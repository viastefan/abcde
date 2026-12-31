import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { getServerT } from "@/lib/i18n/server";
import { TARIFE, TEAM_PREIS_EUR_PRO_PERSON, ULTRA_PREIS_EUR_PRO_PERSON, einstieg, euro } from "@/lib/tarif";
import SiteIcon from "@/components/site/SiteIcon";
import Aufklappen from "./Aufklappen";
import NeuOrt from "./NeuOrt";
import { NelloBild, NelloDenkt } from "./NelloFigur";
import NelloSeide from "./NelloSeide";
import UltraGrund from "./UltraGrund";
import s from "./streifen.module.css";

/**
 * Dritter Block der neuen Startseite (Stefan, 30.12.2026, Vorlage „Made in Raylight"): ein Feld ist offen, die übrigen stehen als schmale,
 * ruhige Streifen mit Zeichen und Name daneben. Maus darüber oder antippen öffnet das nächste. Inhalte und Beispieldaten sind die der alten Startseite (SiteBento).
 * Kein Feld hat einen eigenen Grund (Stefan, 31.12.2026: „ohne so viel Hintergründe ruhiger"): Text oben links, Taste oben rechts, darunter die Grafik. Alle acht beginnen auf derselben Höhe und werden vom unteren Rand angeschnitten.
 * Welches Feld offen ist, hält ein Kästchen je Feld (Aufklappen.tsx): am Rechner ist immer genau eins an, am Handy jedes für sich.
 */
const Haken = () => <svg viewBox="0 0 12 12" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>;
const Schloss = () => <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="9.5" rx="2.5" /><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></svg>;
/* eslint-disable @next/next/no-img-element */
const Handy = ({ n }: { n: string }) => <img src={`/media/neu/app/handy-${n}.webp?v=6`} alt="" loading="lazy" draggable={false} />;

const ZEICHEN: Record<string, string> = { nello: "zauber", schicht: "uhr", protokoll: "aufgaben", lohn: "schluessel", standort: "objekte", wechsel: "freigabe", handy: "team", preise: "preise" };

export default async function NeuStreifen() {
  const { t } = await getServerT();
  const [satz, wort] = t("site.neu.st.h2").split("|"), rest = satz.split(" "), vor = rest.pop(); // das letzte Wort bleibt mit dem Zeichen und „App" in einer Zeile
  const preise: [string, number | null, string][] = [
    [TARIFE.free.name, 0, t("site.bt.g.immer")],
    [TARIFE.team.name, TEAM_PREIS_EUR_PRO_PERSON, t("site.bt.g.per")],
    [TARIFE.ultra.name, ULTRA_PREIS_EUR_PRO_PERSON, t("site.bt.g.per")],
  ];
  const felder: { k: string; titel: string; text: string; bild: ReactNode; link?: [string, string] }[] = [
    { k: "nello", titel: t("site.bt.a.t"), text: t("site.bt.a.p"), link: ["/ki", t("site.bt.a.link")], bild: (
      <div className={`${s.karte} ${s.chat}`}>
        <header><NelloBild size={34} /><b>Nello</b><span className={s.stimme}><NelloSeide size={24} /></span></header>
        <p className={s.du}>{t("site.bt.a.q")}</p>
        <div className={s.verlauf}>{[0, 1].map((i) => <div key={i} data-platz={!i || undefined}><span className={s.antwort}><span><p className={s.er}>{t("site.bt.a.a")}</p></span></span><small className={s.quelle}>{i ? <NelloDenkt text={t("site.neu.schaut")} /> : "\u00a0"}</small></div>)}</div>
        <footer className={s.eingabe}><span><b>{t("site.bt.a.q")}</b></span><i><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" /></svg></i></footer>
      </div>) },
    { k: "schicht", titel: t("site.bt.b.t"), text: t("site.bt.b.p"), bild: (
      <>
        <img className={s.foto} src="/photos/neu/transporter-handy.webp" alt="" loading="lazy" draggable={false} />
        <div className={`${s.karte} ${s.push} ${s.meldung}`}><img src="/icons/icon-192.png?v=101" alt="" width={44} height={44} /><span><b>{t("site.schutz.g.start")}<time>06:02</time></b><small>Marco Beispiel · Praxis Dr. Sommer</small></span></div>
      </>) },
    { k: "protokoll", titel: t("site.schutz.s2t"), text: t("site.schutz.s2p"), bild: (
      <div className={`${s.karte} ${s.log}`}>
        <header><span>{t("site.schutz.g.aven")}</span><em><Schloss />{t("site.schutz.g.lock")}</em></header>
        <div className={s.spur}><i /><i /><i /></div>
        {([["start", "Büro am Stadtpark", "06:02"], ["pause", "30 min", "09:30"], ["ende", "Büro am Stadtpark", "14:02"]] as const).map(([a, o, z]) => <div key={a} className={s.zeile}><span><b>{t(`site.schutz.g.${a}`)}</b><small>{o}</small></span><time>{z}</time></div>)}
        <footer><span>{t("site.schutz.g.zeit")}</span><b>7 h 30 min</b></footer>
      </div>) },
    { k: "lohn", titel: t("site.schutz.s3t"), text: t("site.schutz.s3p"), bild: (
      <div className={`${s.karte} ${s.lohn}`}><header><span>{t("site.schutz.g.lohn")}</span><em><Schloss />{t("site.schutz.g.lock")}</em></header><b>18,00 €</b><small>{t("site.schutz.g.hint")}</small></div>) },
    { k: "standort", titel: t("site.schutz.s1t"), text: t("site.schutz.s1p"), bild: (
      <>
        <NeuOrt />
        <div className={`${s.karte} ${s.push} ${s.ort}`}><i><Haken /></i><span><b>Büro am Stadtpark</b><small className={s.wechselnd}><span>{t("site.neu.unterwegs")}</span><span>{t("site.schutz.g.ok")}</span></small></span><time><u /> m</time></div>
      </>) },
    { k: "wechsel", titel: t("site.bt.f.t"), text: t("site.uz.band"), link: ["/wechsel", t("site.uz.btn")], bild: (
      <div className={`${s.karte} ${s.dateien}`}>{["Team.xlsx", "Objekte.pdf", "Dienstplan.jpg"].map((f, i) => <div key={f} style={{ "--i": i } as CSSProperties}><em>{f.split(".")[1].toUpperCase()}</em><span><b>{f}</b><u><i /></u></span><i className={s.fertig}><Haken /></i></div>)}</div>) },
    { k: "handy", titel: t("site.bt.h.t"), text: t("site.bt.h.p"), link: ["/download", t("site.bt.h.link")], bild: <div className={s.handys}><Handy n="plan" /><Handy n="heute" /><Handy n="team" /></div> },
    { k: "preise", titel: t("site.bt.g.t"), text: `${t("site.bt.g.p")} ${t("site.bt.g.netto", { plus: euro(einstieg("team")), ultra: euro(einstieg("ultra")) })}`, link: ["/preise", t("site.bt.g.link")], bild: (
      <div className={s.stufen}>{preise.map(([n, p, z], i) => <div key={n} className={s.karte}>{i === 2 ? <UltraGrund /> : null}<b>{n}</b><span><strong>{p == null ? "" : euro(p)}</strong><small>{z}</small></span></div>)}</div>) },
  ];
  return (
    <section className={s.block} aria-labelledby="neu-streifen">
      <h2 id="neu-streifen">{rest.join(" ")} <b className={s.app}>{vor} <img src="/icons/icon-192.png?v=101" alt="" width={36} height={36} /><span>{wort}</span></b></h2>
      <Aufklappen className={s.reihe}>
        {felder.map((f, i) => (
          <article key={f.k} className={s.feld} data-feld>
            <input type="checkbox" id={`neu-${f.k}`} defaultChecked={i === 0} aria-label={t(`site.neu.f.${f.k}`)} />
            <label htmlFor={`neu-${f.k}`} aria-hidden><SiteIcon name={ZEICHEN[f.k]} size={40} flach /><span>{t(`site.neu.f.${f.k}`)}</span></label>
            <div className={s.text}>
              <h3>{f.titel}</h3>
              <p>{f.text}</p>
              {f.link && <Link prefetch={false} href={f.link[0]}>{f.link[1]}</Link>}
            </div>
            <div className={s.szene} aria-hidden={f.k === "standort" ? undefined : true}>{f.bild}</div>
          </article>
        ))}
      </Aufklappen>
    </section>
  );
}
