"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Marktplatz-Bühne (Stefan, 22.12.2026): statt des großen blauen Radars eine ruhige, helle Bühne mit
 * zwei Ansichten zum Umschalten: so sieht es eine Putzfee, so sieht es ein Betrieb. Alles Beispiele,
 * die Köpfe sind Symbolbilder (public/kugel/CREDITS.md), die Beträge stammen aus der bisherigen Radar-Grafik.
 */
const JOBS = [
  { bild: "/photos/k/praxis-raum-1.webp", t: "Praxis Dr. Sommer", wann: "site.mb.j1", geld: "72 €" },
  { bild: "/photos/k/buero-kunde-1.webp", t: "Büro am Stadtpark", wann: "site.mb.j2", geld: "56 €" },
  { bild: "/photos/k/reinigung-treppenhaus.webp", t: "Treppenhaus Lindenstraße", wann: "site.mb.j3", geld: "190 €" },
];
const LEUTE = [
  { bild: "/kugel/p04.webp", n: "Anna", km: "3 km" },
  { bild: "/kugel/p03.webp", n: "Marco", km: "5 km" },
  { bild: "/kugel/p07.webp", n: "Kerstin", km: "8 km" },
];

export default function MarktBuehne() {
  const { t } = useT();
  const [wer, setWer] = useState<"fee" | "firma">("fee");
  return (
    <div className="mb site-keep">
      <div className="mb-tabs" role="tablist" aria-label={t("site.mb.wahl")}>
        {(["fee", "firma"] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={wer === k} className={wer === k ? "is-on" : ""} onClick={() => setWer(k)}>{t(`site.mb.${k}`)}</button>
        ))}
      </div>
      <div className="mb-buehne">
        <i className="mb-raster" aria-hidden />
        {wer === "fee" ? (
          <div key="fee" className="mb-ansicht">
            <div className="mb-ich">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/kugel/p04.webp" alt="" width={56} height={56} />
              <b>{t("site.mb.profil")}</b>
              <small>{t("site.mb.umkreis")}</small>
              <span className="mb-chips"><i>{t("site.mb.c1")}</i><i>{t("site.mb.c2")}</i></span>
            </div>
            <ul className="mb-liste">
              {JOBS.map((j, n) => (
                <li key={j.t} style={{ ["--n" as string]: n }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={j.bild} alt="" width={48} height={48} />
                  <span><b>{j.t}</b><small>{t(j.wann)}</small></span>
                  <em>{j.geld}</em>
                  {n === 0 && <u>{t("site.mb.annehmen")}</u>}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div key="firma" className="mb-ansicht">
            <div className="mb-ich">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/photos/k/praxis-raum-1.webp" alt="" width={56} height={56} />
              <b>Praxis Dr. Sommer</b>
              <small>{t("site.mb.j1")}</small>
              <span className="mb-chips"><i>72 €</i><i>{t("site.mb.offen")}</i></span>
            </div>
            <ul className="mb-liste">
              {LEUTE.map((p, n) => (
                <li key={p.n} style={{ ["--n" as string]: n }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.bild} alt="" width={48} height={48} className="is-rund" />
                  <span><b>{p.n}</b><small>{t("site.mb.nah")} · {p.km}</small></span>
                  {n === 0 && <u>{t("site.mb.zusagen")}</u>}
                </li>
              ))}
            </ul>
          </div>
        )}
        <small className="mb-hinweis">{t("site.mb.beispiel")}</small>
      </div>
    </div>
  );
}
