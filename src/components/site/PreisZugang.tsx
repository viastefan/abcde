"use client";

import Link from "next/link";
import { SbnFragen } from "./SeitenTeile";
import { useT } from "@/lib/i18n/client";
import { euro, monatspreis } from "@/lib/tarif";
import { ABRECHNUNG_TX as TX } from "@/lib/preis-texte";

/**
 * „Abrechnung & App-Zugang" (Stefan, 26.12.2026): die Leitung bucht und verwaltet im Web,
 * das Team nutzt die App kostenlos im Browser. Vom Laden erst schreiben, wenn sie in den Stores steht (28.12.2026). Nichts über Store-Provisionen, das ist kein Kundenthema.
 * Zahlungsarten stehen bewusst nicht hier, bis sie in Stripe festgelegt sind.
 */
const Haken = () => <svg viewBox="0 0 16 16" aria-hidden><path d="M3 8.6l3.3 3.3L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

export default function PreisZugang() {
  const { lang } = useT();
  const x = TX[lang] ?? TX.de;
  return (
    <section className="pz" id="abrechnung">
      <div className="pz-kopf"><h2>{x.h}</h2><p>{x.p}</p></div>
      <div className="pz-zwei">
        <article className="pz-k ist-chef">
          <h3>{x.ch}</h3>
          <ul>{x.cl.map((l) => <li key={l}><Haken /><span>{l}</span></li>)}</ul>
          <div className="pz-g pz-rech"><b>{x.rech}</b><b>{euro(monatspreis("team", 15))}</b><span>{x.fuer}</span><span>{x.netto}</span></div>
        </article>
        <article className="pz-k ist-team">
          <h3>{x.th}</h3>
          <ul>{x.tl.map((l) => <li key={l}><Haken /><span>{l}</span></li>)}</ul>
          <div className="pz-g pz-apps">
            {["p07", "p04", "p20", "p22"].map((k) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={k} src={`/kugel/${k}.webp`} alt="" loading="lazy" />
            ))}
            <span>{x.frei}</span><b>0 €</b>
          </div>
        </article>
      </div>
      <div className="sbn pz-fragen"><SbnFragen titel={x.fh} fragen={x.f} /></div>
    </section>
  );
}
