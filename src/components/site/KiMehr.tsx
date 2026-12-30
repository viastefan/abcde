"use client";

import Link from "next/link";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import Gleiter from "@/components/site/Gleiter";

/**
 * KI-Seite unten (Stefan, 22.12.2026): Woche, Fähigkeiten und Tarife in einem Abschnitt mit Reitern,
 * statt vier einzelner Abschnitte. Texte sind die bisherigen; die Sicherheit steht schon bei „Was Nello darf“.
 */
type Preise = { free: string; team: string; ultra: string; teamP: string; ultraP: string };
const FAEHIG = [
  { n: 1, ico: "kalender", p: "site.kx.ab1.p" },
  { n: 2, ico: "aufgaben", p: "site.ki.ab2.p" },
  { n: 3, ico: "chat", p: "site.kx.ab3.p" },
  { n: 4, ico: "dokumente", p: "site.ki.ab4.p" },
  { n: 5, ico: "team", p: "site.ki.ab5.p" },
];

export default function KiMehr({ preise, tarif }: { preise: Preise; tarif: string }) {
  const { t } = useT();
  const [n, setN] = useState(0);
  const tage = t("site.kx.days").split(",");
  const karten = [
    { id: "free", name: preise.free, preis: "0 €", sub: t("site.kx.tf.forever"), chip: t("site.kx.tf.c0"), text: t("site.kx.tf.free") },
    { id: "team", name: preise.team, preis: preise.teamP, sub: t("site.kx.tf.per"), chip: t("site.kx.tf.c1"), text: t("site.kx.tf.team"), top: true },
    { id: "ultra", name: preise.ultra, preis: preise.ultraP, sub: t("site.kx.tf.per"), chip: t("site.kx.tf.c2"), text: t("site.kx.tf.ultra") },
  ];
  return (
    <section className="kmh" aria-label={t("site.km.h2")}>
      <h2 className="kmh-h">{t("site.km.h2")}</h2>
      <div className="kmh-tabs" role="tablist">
        <Gleiter />
        {[1, 2, 3].map((i) => (
          <button key={i} type="button" role="tab" aria-selected={n === i - 1} className={n === i - 1 ? "is-on" : ""} onClick={() => setN(i - 1)}>{t(`site.km.t${i}`)}</button>
        ))}
      </div>
      <div className="kmh-box" key={n}>
        {n === 0 && (
          <>
            <div className="kmh-tx">
              <h3>{t("site.kx.wk.h")}</h3>
              <p>{t("site.kx.wk.p")}</p>
              <small>{t("site.ki.wk.note", { tarif })}</small>
            </div>
            <div className="kmh-bild" aria-hidden>
              <i className="mu mu-himmel" />
              <div className="kmh-woche">
                {tage.map((d, i) => (
                  <div key={d} style={{ ["--i" as string]: i }}><span>{d}</span><i /><i className="is-b" />{i !== 3 && <i />}</div>
                ))}
              </div>
              <span className="kmh-auto">{t("site.ki.wk.btn")}</span>
            </div>
          </>
        )}
        {n === 1 && (
          <>
            <div className="kmh-tx">
              <h3>{t("site.km.2h")}</h3>
              <p>{t("site.km.2p")}</p>
            </div>
            <ul className="kmh-liste">
              {FAEHIG.map((a) => (
                <li key={a.n}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <i><img src={`/icons3d/${a.ico}.png`} alt="" width={28} height={28} loading="lazy" /></i>
                  <span><b>{t(`site.ki.ab${a.n}.h`)}</b><em>{t(a.p)}</em></span>
                </li>
              ))}
            </ul>
          </>
        )}
        {n === 2 && (
          <>
            <div className="kmh-tx">
              <h3>{t("site.kx.tf.h")}</h3>
              <Link prefetch={false} href="/preise" className="kmh-link">{t("site.kx.tf.all")}<svg width="6" height="10" viewBox="0 0 6 10" fill="none" aria-hidden><path d="M1 1l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></Link>
            </div>
            <ul className="kmh-tarife">
              {karten.map((c) => (
                <li key={c.id} className={c.top ? "is-top" : ""}>
                  <span className="kmh-tn"><b>{c.name}</b><i>{c.chip}</i></span>
                  <span className="kmh-tp"><strong>{c.preis}</strong><small>{c.sub}</small></span>
                  <em>{c.text}</em>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
