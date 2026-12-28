"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Marktplatz-Bühne im Programmfenster (Stefan, 28.12.2026: „den ruhigen Notion-Stil in die Grafiken einbauen"): ein Fenster auf gemaltem Grund,
 * die beiden Ansichten sind die Reiter in der Fensterleiste. Links wer man ist, in der Mitte die Liste, rechts die Karte: dasselbe gemalte
 * Viertel wie in der Kamerafahrt, von oben gerendert (scripts/viertel.py k0). Alles Beispiele, die Köpfe sind Symbolbilder (public/kugel/CREDITS.md).
 */
const JOBS = [
  { bild: "/photos/k/praxis-raum-1.webp", t: "Praxis Dr. Sommer", wann: "site.mb.j1", geld: "72 €" },
  { bild: "/photos/k/buero-kunde-1.webp", t: "Büro am Stadtpark", wann: "site.mb.j2", geld: "56 €" },
  { bild: "/photos/k/reinigung-treppenhaus.webp", t: "Treppenhaus Lindenstraße", wann: "site.mb.j3", geld: "190 €" },
];
const LEUTE = [
  { bild: "/kugel/p07.webp", n: "Anna", km: "3 km" },
  { bild: "/kugel/p04.webp", n: "Marco", km: "5 km" },
  { bild: "/kugel/p20.webp", n: "Kerstin", km: "8 km" },
];
/** Orte der Häuser auf der Karte in Prozent (viertel.py druckt sie als KARTE). */
const ORT = [[50, 41], [22, 56], [66, 67]];
const FERN = [[28, 40], [76, 34], [67, 74]];

export default function MarktBuehne() {
  const { t } = useT();
  const [wer, setWer] = useState<"fee" | "firma">("fee");
  const fee = wer === "fee";
  /* eslint-disable @next/next/no-img-element */
  return (
    <div className="mb site-keep">
      <div className="mb-buehne">
        <div className="mb-fe">
          <div className="mb-leiste">
            <span className="mb-punkte" aria-hidden><i /><i /><i /></span>
            <div className="mb-reiter" role="tablist" aria-label={t("site.mb.wahl")}>
              {(["fee", "firma"] as const).map((k) => (
                <button key={k} type="button" role="tab" aria-selected={wer === k} className={wer === k ? "is-on" : ""} onClick={() => setWer(k)}>{t(`site.mb.${k}`)}</button>
              ))}
            </div>
          </div>
          <div key={wer} className="mb-ansicht">
            <div className="mb-ich">
              <img src={fee ? "/kugel/p04.webp" : "/photos/k/praxis-raum-1.webp"} alt="" width={56} height={56} className={fee ? "is-rund" : ""} />
              <b>{fee ? t("site.mb.profil") : "Praxis Dr. Sommer"}</b>
              <small>{fee ? t("site.mb.umkreis") : t("site.mb.j1")}</small>
              <span className="mb-chips"><i>{fee ? t("site.mb.c1") : "72 €"}</i><i>{fee ? t("site.mb.c2") : t("site.mb.offen")}</i></span>
            </div>
            <ul className="mb-liste">
              {fee ? JOBS.map((j, n) => (
                <li key={j.t} style={{ ["--n" as string]: n }}>
                  <img src={j.bild} alt="" width={48} height={48} />
                  <span><b>{j.t}</b><small>{t(j.wann)}</small></span>
                  <em>{j.geld}</em>
                  {n === 0 && <u>{t("site.mb.annehmen")}</u>}
                </li>
              )) : LEUTE.map((p, n) => (
                <li key={p.n} style={{ ["--n" as string]: n }}>
                  <img src={p.bild} alt="" width={48} height={48} className="is-rund" />
                  <span><b>{p.n}</b><small>{t("site.mb.nah")} · {p.km}</small></span>
                  {n === 0 && <u>{t("site.mb.zusagen")}</u>}
                </li>
              ))}
            </ul>
            <div className="mb-karte" aria-hidden>
              <div className="mb-plan"><div className="mb-welt">
                <img src="/media/viertel/karte.webp" alt="" loading="lazy" />
                {(fee ? JOBS : LEUTE).map((x, n) => (
                  <span key={n} className={fee ? "mb-nadel" : "mb-nadel ist-kopf"} style={{ left: `${(fee ? ORT : FERN)[n][0]}%`, top: `${(fee ? ORT : FERN)[n][1]}%`, ["--n" as string]: n }}>{"geld" in x ? x.geld : <img src={x.bild} alt="" />}</span>
                ))}
              </div></div>
            </div>
          </div>
        </div>
        <small className="mb-hinweis">{t("site.mb.beispiel")}</small>
      </div>
    </div>
  );
  /* eslint-enable @next/next/no-img-element */
}
