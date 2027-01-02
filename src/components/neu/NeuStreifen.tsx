import Link from "next/link";
import { getServerT } from "@/lib/i18n/server";
import { einstieg, euro } from "@/lib/tarif";
import Aufklappen from "./Aufklappen";
import Spot from "./Spot";
import type { SpotName } from "./spots/spiel";
import { HELL } from "./spots/takt";
import s from "./streifen.module.css";

/**
 * Dritter Block der neuen Startseite (Stefan, 30.12.2026, Vorlage „Made in Raylight"; am 31.12., 22 Uhr, ganz umgebaut): ein Feld ist offen und wird von einem 15-Sekunden-Spot ganz ausgefüllt,
 * die übrigen stehen als schmale weiße Streifen daneben. Farbe gibt es nur im offenen Feld, und dort je Spot genau eine aus unserer Palette: meistens Blau, dazu Sand (Lohn) und Rosa (Wechsel); der Handy-Spot hat sein Himmelfoto (Stefan, 31.12.2026, nachts: „nicht so viel Farben, eher weiß"). Im offenen Feld stehen nur der Name oben links und ein Satz unten links („nur ein Text darin, ohne t2").
 * Der frühere Fließtext steht weiter im Quelltext, nur für Vorleseprogramme. Führt ein Feld auf eine Seite, ist es ganz anklickbar.
 * Welches Feld offen ist, hält ein Kästchen je Feld (Aufklappen.tsx): am Rechner ist immer genau eins an, am Handy jedes für sich.
 */
export default async function NeuStreifen() {
  const { t, lang } = await getServerT();
  const [satz, wort] = t("site.neu.st.h2").split("|"), rest = satz.split(" "), vor = rest.pop(); // das letzte Wort bleibt mit dem Zeichen und „App" in einer Zeile
  const felder: { k: SpotName; titel: string; text: string; link?: [string, string] }[] = [
    { k: "nello", titel: t("site.bt.a.t"), text: t("site.bt.a.p"), link: ["/ki", t("site.bt.a.link")] },
    { k: "schicht", titel: t("site.bt.b.t"), text: t("site.bt.b.p") },
    { k: "protokoll", titel: t("site.schutz.s2t"), text: t("site.schutz.s2p") },
    { k: "lohn", titel: t("site.schutz.s3t"), text: t("site.schutz.s3p") },
    { k: "standort", titel: t("site.schutz.s1t"), text: t("site.schutz.s1p") },
    { k: "wechsel", titel: t("site.bt.f.t"), text: t("site.uz.band"), link: ["/wechsel", t("site.uz.btn")] },
    { k: "handy", titel: t("site.bt.h.t"), text: t("site.bt.h.p"), link: ["/download", t("site.bt.h.link")] },
    { k: "preise", titel: t("site.bt.g.t"), text: `${t("site.bt.g.p")} ${t("site.bt.g.netto", { plus: euro(einstieg("team")), ultra: euro(einstieg("ultra")) })}`, link: ["/preise", t("site.bt.g.link")] },
  ];
  const punkt = (x: string) => (/[.!?…]$/.test(x) ? x : `${x}.`);
  return (
    <section className={s.block} aria-labelledby="neu-streifen">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <h2 id="neu-streifen">{rest.join(" ")} <b className={s.app}>{vor} <img src="/icons/icon-192.png?v=101" alt="" width={36} height={36} /><span>{wort}</span></b></h2>
      <Aufklappen className={s.reihe}>
        {felder.map((f, i) => (
          <article key={f.k} className={s.feld} data-feld data-hell={HELL.includes(f.k) || undefined}>
            <input type="checkbox" id={`neu-${f.k}`} defaultChecked={i === 0} aria-label={t(`site.neu.f.${f.k}`)} />
            <div className={s.film} aria-hidden><i style={{ backgroundImage: `url(/media/neu/spot/${f.k}.webp?v=4)` }} /><Spot name={f.k} lang={lang} /></div>
            <label htmlFor={`neu-${f.k}`} aria-hidden><span>{t(`site.neu.f.${f.k}`)}</span></label>
            <div className={s.text}>
              <small aria-hidden>{t(`site.neu.f.${f.k}`)}</small>
              <h3>{punkt(f.titel)}</h3>
              <p>{f.text}</p>
              {f.link && <Link prefetch={false} href={f.link[0]} aria-label={f.link[1]}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M7 17 17 7M9 7h8v8" /></svg></Link>}
            </div>
          </article>
        ))}
      </Aufklappen>
    </section>
  );
}
