"use client";

import Link from "next/link";
import MapArt from "./MapArt";
import Iris from "@/components/Iris";
import { useT } from "@/lib/i18n/client";
import { useInView } from "./useInView";
import { TARIFE, TEAM_PREIS_EUR_PRO_PERSON, ULTRA_PREIS_EUR_PRO_PERSON, euro } from "@/lib/tarif";

/**
 * Startseite ab dem dritten Abschnitt als Bento (Stefan, 21.12.2026): Kästen in einem Raster, in jedem
 * eine Zeichnung aus der App. Beispieldaten, keine Kundenzahlen, Preise aus lib/tarif.ts.
 */
const Haken = () => (
  <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>
);
const Schloss = () => (
  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="5" y="11" width="14" height="9.5" rx="2.5" /><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></svg>
);
const Pfeil = () => (
  <svg width="6" height="10" viewBox="0 0 6 10" fill="none" aria-hidden><path d="M1 1l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

export default function SiteBento() {
  const { t } = useT();
  const { ref, seen } = useInView<HTMLElement>(0.05);
  const log: [string, string, string][] = [
    ["06:02", "start", "Büro am Stadtpark"],
    ["09:30", "pause", "30 min"],
    ["14:02", "ende", "Büro am Stadtpark"],
  ];
  const preise: [string, string, string][] = [
    [TARIFE.free.name, euro(0), t("site.bt.g.immer")],
    [TARIFE.team.name, TEAM_PREIS_EUR_PRO_PERSON == null ? "" : euro(TEAM_PREIS_EUR_PRO_PERSON), t("site.bt.g.per")],
    [TARIFE.ultra.name, ULTRA_PREIS_EUR_PRO_PERSON == null ? "" : euro(ULTRA_PREIS_EUR_PRO_PERSON), t("site.bt.g.per")],
  ];
  return (
    <section ref={ref} id="funktionen" className={`bt scroll-mt-28${seen ? " is-sicht" : ""}`} aria-label={t("site.bt.h2a")}>
      <div className="bt-raster" aria-hidden><i /><i /></div>
      <div className="bt-kopf">
        <h2 className="bt-h">{t("site.bt.h2a")} <span>{t("site.bt.h2b")}</span></h2>
      </div>
      <div className="bt-grid">
        {/* Aven */}
        <article className="bt-box bt-a">
          <div className="bt-vis bt-chat" aria-hidden>
            <p className="bt-b bt-b-ich">{t("site.bt.a.q")}</p>
            <p className="bt-b bt-b-aven"><span className="bt-av"><Iris size={22} tone="grau" /></span><span>{t("site.bt.a.a")}</span></p>
            <p className="bt-denkt"><span className="bt-av"><i /><i /><i /></span>{t("site.bt.a.think")}</p>
          </div>
          <div className="bt-tx">
            <h3>{t("site.bt.a.t")}</h3>
            <p>{t("site.bt.a.p")}</p>
            <Link href="/ki" className="bt-link">{t("site.bt.a.link")}<Pfeil /></Link>
          </div>
        </article>

        {/* Schicht starten: echtes Foto mit Mitteilung */}
        <article className="bt-box bt-foto">
          <div className="bt-vis bt-bild" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/photos/boden-reinigung-1.jpg" alt="" loading="lazy" draggable={false} />
            <div className="bt-push">
              <i className="bt-push-logo" />
              <span><b>Stundello</b><small>{t("site.schutz.g.start")} · Praxis Dr. Sommer · 06:02</small></span>
            </div>
          </div>
          <div className="bt-tx">
            <h3>{t("site.bt.b.t")}</h3>
            <p>{t("site.bt.b.p")}</p>
          </div>
        </article>

        {/* Standort */}
        <article className="bt-box bt-karte">
          <div className="bt-vis bt-map" aria-hidden>
            <MapArt mode="geo" />
            <div className="bt-ort">
              <span className="bt-ok"><Haken /></span>
              <span><b>Büro am Stadtpark</b><small>{t("site.schutz.g.ok")} · 12 m</small></span>
            </div>
          </div>
          <div className="bt-tx">
            <h3>{t("site.schutz.s1t")}</h3>
            <p>{t("site.schutz.s1p")}</p>
          </div>
        </article>

        {/* Protokoll */}
        <article className="bt-box bt-prot">
          <div className="bt-vis bt-log" aria-hidden>
            <div className="bt-log-k"><span>{t("site.schutz.g.aven")}</span><em><Schloss />{t("site.schutz.g.lock")}</em></div>
            <ol>
              {log.map(([z, k, o], n) => (
                <li key={z} style={{ ["--n" as string]: n }}>
                  <time>{z}</time>
                  <i className={`is-${k}`} />
                  <span><b>{t(`site.schutz.g.${k}`)}</b><small>{o}</small></span>
                </li>
              ))}
            </ol>
          </div>
          <div className="bt-tx">
            <h3>{t("site.schutz.s2t")}</h3>
            <p>{t("site.schutz.s2p")}</p>
          </div>
        </article>

        {/* Lohn */}
        <article className="bt-box bt-lohn">
          <div className="bt-vis bt-geld" aria-hidden>
            <div className="bt-vertrag">
              <small>{t("site.schutz.g.lohn")}<em><Schloss />{t("site.schutz.g.lock")}</em></small>
              <b>18,00 €</b>
              <span>{t("site.schutz.g.hint")}</span>
            </div>
          </div>
          <div className="bt-tx">
            <h3>{t("site.schutz.s3t")}</h3>
            <p>{t("site.schutz.s3p")}</p>
          </div>
        </article>

        {/* Wechsel */}
        <article className="bt-box bt-um">
          <div className="bt-vis bt-dateien" aria-hidden>
            {["Team.xlsx", "Objekte.pdf", "Dienstplan.jpg"].map((f, n) => (
              <span key={f} className="bt-datei" style={{ ["--n" as string]: n }}><i><Haken /></i>{f}</span>
            ))}
          </div>
          <div className="bt-tx">
            <h3>{t("site.bt.f.t")}</h3>
            <p>{t("site.uz.band")}</p>
            <Link href="/wechsel" className="bt-link">{t("site.uz.btn")}<Pfeil /></Link>
          </div>
        </article>

        {/* Preise */}
        <article className="bt-box bt-preis">
          <div className="bt-vis bt-tarife" aria-hidden>
            {preise.map(([n, p, z]) => (
              <div key={n} className="bt-tarif"><b>{n}</b><span><strong>{p}</strong><small>{z}</small></span></div>
            ))}
          </div>
          <div className="bt-tx">
            <h3>{t("site.bt.g.t")}</h3>
            <p>{t("site.bt.g.p")}</p>
            <Link href="/preise" className="bt-link">{t("site.bt.g.link")}<Pfeil /></Link>
          </div>
        </article>
      </div>
    </section>
  );
}
