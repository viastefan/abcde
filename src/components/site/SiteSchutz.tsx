"use client";

import MapArt from "./MapArt";
import { useT } from "@/lib/i18n/client";
import Iris from "@/components/Iris";
import { useInView } from "./useInView";
import { useId } from "react";

/**
 * Zeiten, die stimmen (Stefan, 16.12.2026): Aven prüft den Standort, protokolliert jede Schicht,
 * der Lohn steht im Vertrag und lässt sich nur durch eine Vertragsänderung ändern.
 * Drei Karten, in jeder einzelne Container wie in der App, ohne Kasten dahinter. Die Zeichnungen
 * laufen von selbst, solange der Abschnitt zu sehen ist. Beispieldaten.
 */
const Haken = () => (
  <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>
);
/** Der Standort-Pin im Google-Maps-Stil (vier Farben, weißer Punkt). */
const Pin = () => {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden>
      <defs><clipPath id={id}><path d="M12 23.2S4.4 16 4.4 9.7a7.6 7.6 0 0 1 15.2 0C19.6 16 12 23.2 12 23.2z" /></clipPath></defs>
      <g clipPath={`url(#${id})`}>
        <rect x="3" y="1" width="9" height="11" fill="#4285F4" />
        <rect x="12" y="1" width="9" height="9" fill="#EA4335" />
        <rect x="3" y="1" width="18" height="5" fill="#EA4335" opacity="0" />
        <path d="M12 10h9v4l-5 4z" fill="#FBBC05" />
        <path d="M3 12h9l4 6-4 6H3z" fill="#34A853" />
        <rect x="12" y="10" width="9" height="3" fill="#FBBC05" />
      </g>
      <circle cx="12" cy="9.7" r="3" fill="#fff" />
    </svg>
  );
};
const Ico = ({ k }: { k: string }) => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden>
    {k === "start" ? <path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.4-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6z" /> : k === "pause" ? <><rect x="6.5" y="5" width="4" height="14" rx="1.4" /><rect x="13.5" y="5" width="4" height="14" rx="1.4" /></> : <rect x="6" y="6" width="12" height="12" rx="2.6" />}
  </svg>
);
/** App-Symbol für Karten auf dem iPhone: eigene Zeichnung in public/brand/karten.svg (lässt sich dort durch das offizielle Zeichen ersetzen). */
const Karten = () => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src="/brand/karten.svg" alt="" width={34} height={34} draggable={false} />
);
const Schloss = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="5" y="11" width="14" height="9.5" rx="2.5" /><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></svg>
);

export default function SiteSchutz() {
  const { t } = useT();
  const { ref, visible } = useInView<HTMLElement>(0.06);
  const rows: [string, string, string][] = [
    ["06:02", "start", "Büro am Stadtpark"],
    ["09:30", "pause", "30 min"],
    ["14:02", "ende", "Büro am Stadtpark"],
  ];
  return (
    <section ref={ref} className={`sg${visible ? " is-sicht" : ""}`} aria-label={t("site.schutz.h2a")}>
      <div className="sg-in">
        <h2 className="sg-h"><span className="sg-h1l">{t("site.schutz.h2a").replace(/\.$/, "")}{/* eslint-disable-next-line @next/next/no-img-element */}<img className="sg-hi" src="/icons3d/kontrolle.png" alt="" draggable={false} /></span> <span>{t("site.schutz.h2b")}</span></h2>
      </div>
      <div className="sg-grid">
        <article className="sg-card">
          <div className="sg-tx"><span className="sg-ti"><img src="/icons3d/bunt/objekte.png" alt="" width={56} height={56} draggable={false} /></span><h3>{t("site.schutz.s1t")}</h3><p>{t("site.schutz.s1p")}</p></div>
          <div className="sg-vis" aria-hidden>
            <div className="sg-geo">
              <MapArt mode="geo" />
              <span className="sg-live"><u />Live</span>
              <span className="sg-m">12 m</span>
            </div>
            <div className="sg-c sg-ort">
              <span className="sg-logos"><span className="sg-lg"><Pin /></span><span className="sg-lg"><Karten /></span></span>
              <span className="sg-ct"><b>Büro am Stadtpark</b>
                <small className="sg-st"><em>{t("site.schutz.g.pruef")}</em><em>{t("site.schutz.g.ok")}</em></small>
              </span>
              <span className="sg-ok"><Haken /></span>
            </div>
          </div>
        </article>
        <article className="sg-card">
          <div className="sg-tx"><span className="sg-ti"><img src="/icons3d/bunt/dokumente.png" alt="" width={56} height={56} draggable={false} /></span><h3>{t("site.schutz.s2t")}</h3><p>{t("site.schutz.s2p")}</p></div>
          <div className="sg-vis" aria-hidden>
            <div className="sg-pk">
              <div className="pk-kopf"><Iris state="generating" size={26} tone="blau" /><span>{t("site.schutz.g.aven")}</span><em className="pk-seal"><Schloss />{t("site.schutz.g.lock")}</em></div>
              {rows.map(([z, k, o], n) => (
                <div key={z} className={`pk-row pk-r${n}${n === 2 ? " is-last" : ""}`}>
                  <i className="pk-ic"><Ico k={k} /></i>
                  <span className="pk-tx"><b>{t(`site.schutz.g.${k}`)}</b><small>{o}</small></span>
                  <time className="pk-t">{z}</time>
                </div>
              ))}
            </div>
          </div>
        </article>
        <article className="sg-card">
          <div className="sg-tx"><span className="sg-ti"><img src="/icons3d/bunt/vertrag.png" alt="" width={56} height={56} draggable={false} /></span><h3>{t("site.schutz.s3t")}</h3><p>{t("site.schutz.s3p")}</p></div>
          <div className="sg-vis" aria-hidden>
            <div className="sg-c sg-lohn">
              <span className="sg-lohn-k"><b>{t("site.schutz.g.avertrag")}</b><small>{t("site.schutz.g.lohn")}</small></span>
              <span className="sg-lock"><Schloss />{t("site.schutz.g.lock")}</span>
              <span className="sg-lohn-z"><b className="sg-zahl">18,00 €</b><small>{t("site.schutz.g.pro")}</small></span>
            </div>
            <div className="sg-c sg-hint"><Schloss /><span>{t("site.schutz.g.hint")}</span></div>
          </div>
        </article>
      </div>
    </section>
  );
}
