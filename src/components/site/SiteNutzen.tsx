"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { useInView } from "./useInView";
import Gleiter from "@/components/site/Gleiter";

/**
 * Vier Bereiche zum Umschalten (Stefan, 21.12.2026): links kurz, worum es geht, rechts eine gemalte
 * Fläche mit vier Punkten. Die Flächen sind eigene Muster aus CSS (Verlauf, feines Raster, Korn).
 * Alle Punkte stehen so auch auf der Seite „Funktionen“.
 */
const TABS = [
  { k: "zeit", bild: "sand" },
  { k: "plan", bild: "himmel" },
  { k: "team", bild: "wiese" },
  { k: "buero", bild: "himmel" },
] as const;

const Haken = () => (
  <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4.500 10.500l3.700 3.700 7.300-8.200" /></svg>
);

export default function SiteNutzen() {
  const { t } = useT();
  const { ref, seen } = useInView<HTMLElement>(0.1);
  const [i, setI] = useState(0);
  const x = TABS[i];
  return (
    <section ref={ref} className={`nz${seen ? " is-sicht" : ""}`} aria-label={t("site.nz.h2")}>
      <h2 className="nz-h">{t("site.nz.h2")}</h2>
      <div className="nz-tabs" role="tablist">
        <Gleiter />
        {TABS.map((y, n) => (
          <button key={y.k} type="button" role="tab" aria-selected={n === i} className={n === i ? "is-on" : ""} onClick={() => setI(n)}>
            {t(`site.nz.${y.k}`)}
          </button>
        ))}
      </div>
      <div className="nz-in">
        <div className="nz-tx" key={x.k}>
          <h3>{t(`site.nz.${x.k}.h`)}</h3>
          <p>{t(`site.nz.${x.k}.p`)}</p>
        </div>
        <div className="nz-bild">
          {TABS.map((y, n) => (
            <i key={y.k} className={`mu mu-${y.bild}${n === i ? " is-on" : ""}`} aria-hidden />
          ))}
          <ul key={x.k}>
            {["a", "b", "c", "d"].map((p, n) => (
              <li key={p} style={{ ["--n" as string]: n }}><Haken /><span>{t(`site.nz.${x.k}.${p}`)}</span></li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
