"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { useInView } from "./useInView";

/**
 * Vier Bereiche zum Umschalten (Stefan, 21.12.2026): links kurz, worum es geht, rechts eine gemalte
 * Fläche mit vier Punkten. Die Flächen sind eigene Bilder (public/media/mal), kein fremdes Material.
 * Alle Punkte stehen so auch auf der Seite „Funktionen“.
 */
const TABS = [
  { k: "zeit", bild: "sand" },
  { k: "plan", bild: "himmel" },
  { k: "team", bild: "wiese" },
  { k: "buero", bild: "nacht" },
] as const;

const Stern = () => (
  <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
    <path d="M10 2.5v4M10 13.5v4M2.5 10h4M13.5 10h4M4.7 4.7l2.6 2.6M12.7 12.7l2.6 2.6M15.3 4.7l-2.6 2.6M7.3 12.7l-2.6 2.6" />
  </svg>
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
            // eslint-disable-next-line @next/next/no-img-element
            <img key={y.k} className={n === i ? "is-on" : ""} src={`/media/mal/${y.bild}.jpg`} alt="" loading="lazy" draggable={false} />
          ))}
          <ul key={x.k}>
            {["a", "b", "c", "d"].map((p, n) => (
              <li key={p} style={{ ["--n" as string]: n }}><Stern /><span>{t(`site.nz.${x.k}.${p}`)}</span></li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
