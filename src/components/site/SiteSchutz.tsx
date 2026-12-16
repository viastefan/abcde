"use client";

import MapArt from "./MapArt";
import { useT } from "@/lib/i18n/client";
import Iris from "@/components/Iris";
import { useInView } from "./useInView";

/**
 * Zeiten, die stimmen (Stefan, 16.12.2026): Aven prüft den Standort, protokolliert jede Schicht,
 * der Lohn steht im Vertrag und lässt sich nur durch eine Vertragsänderung ändern.
 * Drei Karten, in jeder einzelne Container wie in der App, ohne Kasten dahinter. Die Zeichnungen
 * laufen von selbst, solange der Abschnitt zu sehen ist. Beispieldaten.
 */
const Haken = () => (
  <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>
);
const Pin = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.4" /></svg>
);
const Schloss = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="5" y="11" width="14" height="9.5" rx="2.5" /><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></svg>
);

export default function SiteSchutz() {
  const { t } = useT();
  const { ref, visible } = useInView<HTMLElement>(0.25);
  const rows: [string, string, string][] = [
    ["06:02", "start", "Büro am Stadtpark"],
    ["09:30", "pause", "30 min"],
    ["14:02", "ende", "Büro am Stadtpark"],
  ];
  return (
    <section ref={ref} className={`sg${visible ? " is-sicht" : ""}`} aria-label={t("site.schutz.h2a")}>
      <div className="sg-in">
        <h2 className="sg-h"><span className="sg-h1l">{t("site.schutz.h2a").replace(/\.$/, "")}{/* eslint-disable-next-line @next/next/no-img-element */}<img className="sg-hi" src="/icons3d/kontrolle.png" alt="" draggable={false} />.</span> <span>{t("site.schutz.h2b")}</span></h2>
      </div>
      <div className="sg-grid">
        <article className="sg-card">
          <div className="sg-tx"><h3>{t("site.schutz.s1t")}</h3><p>{t("site.schutz.s1p")}</p></div>
          <div className="sg-vis" aria-hidden>
            <div className="sg-geo">
              <MapArt mode="geo" />
              <span className="sg-live"><u />Live</span>
              <span className="sg-m">12 m</span>
            </div>
            <div className="sg-c sg-ort">
              <span className="sg-pin"><i /><i /><Pin /></span>
              <span className="sg-ct"><b>Büro am Stadtpark</b>
                <small className="sg-st"><em>{t("site.schutz.g.pruef")}</em><em>{t("site.schutz.g.ok")}</em></small>
              </span>
              <span className="sg-ok"><Haken /></span>
            </div>
          </div>
        </article>
        <article className="sg-card">
          <div className="sg-tx"><h3>{t("site.schutz.s2t")}</h3><p>{t("site.schutz.s2p")}</p></div>
          <div className="sg-vis" aria-hidden>
            <div className="sg-c sg-proto">
              <ul>
                {rows.map(([z, k, o], n) => (
                  <li key={z} style={{ ["--n" as string]: n }}><i /><span><b>{t(`site.schutz.g.${k}`)}</b><small>{o}</small></span><time>{z}</time></li>
                ))}
              </ul>
              <div className="sg-av"><Iris state="idle" size={22} tone="grau" /><span>{t("site.schutz.g.aven")}</span></div>
            </div>
          </div>
        </article>
        <article className="sg-card">
          <div className="sg-tx"><h3>{t("site.schutz.s3t")}</h3><p>{t("site.schutz.s3p")}</p></div>
          <div className="sg-vis" aria-hidden>
            <div className="sg-c sg-lohn">
              <span className="sg-ct"><small>{t("site.schutz.g.lohn")}</small><b className="sg-zahl">18,00 €</b></span>
              <span className="sg-lock"><Schloss />{t("site.schutz.g.lock")}</span>
            </div>
            <div className="sg-c sg-hint"><Schloss /><span>{t("site.schutz.g.hint")}</span></div>
          </div>
        </article>
      </div>
    </section>
  );
}
