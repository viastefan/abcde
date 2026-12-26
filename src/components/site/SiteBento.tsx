"use client";

import { CONSENT_CHANGED_EVENT, readConsent } from "@/lib/consent";
import Iphone from "./Iphone";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import MapArt from "./MapArt";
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

/** Echte Google-Karte (dieselbe wie in der App), erst nach Klick geladen: vorher verbindet sich nichts mit Google. */
type KW = Window & { SchiftaMap?: (el: HTMLElement, onPick: (id: string) => void) => { update: (d: unknown) => void; destroy: () => void } };
function EchteKarte() {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let aus = false; let h: { destroy: () => void } | null = null;
    const start = () => {
      const w = window as unknown as KW;
      if (aus || !el.current || !w.SchiftaMap) return;
      const k = w.SchiftaMap(el.current, () => {});
      k.update({ lat: 48.5372, lng: 12.152, km: 0.4, dark: document.documentElement.classList.contains("dark"), key: "", initials: "", pins: [] });
      h = k;
    };
    if ((window as unknown as KW).SchiftaMap) start();
    else { const sk = document.createElement("script"); sk.src = "/market-map.js?v=4"; sk.onload = start; document.head.appendChild(sk); }
    return () => { aus = true; h?.destroy(); };
  }, []);
  return <div ref={el} className="bt-echt" />;
}

export default function SiteBento() {
  const [echt, setEcht] = useState(false);
  // Mit Cookie-Zustimmung („Alle akzeptieren“) lädt die echte Karte von selbst (Stefan, 22.12.2026), sonst erst nach Klick.
  useEffect(() => {
    const pruefe = () => { if (readConsent()?.statistics) setEcht(true); };
    pruefe();
    window.addEventListener(CONSENT_CHANGED_EVENT, pruefe);
    return () => window.removeEventListener(CONSENT_CHANGED_EVENT, pruefe);
  }, []);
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
        {/* Schicht starten: echtes Foto mit Mitteilung */}
        <article className="bt-box bt-foto">
          <div className="bt-vis bt-bild" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/photos/schicht-start-polo.webp" alt="" loading="lazy" draggable={false} />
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
          <div className="bt-vis bt-map">
            {/* Das Schild steht unter der Karte, nicht darauf: auf der Google-Karte lag es über deren eigenen Tasten und Hinweisen (Stefan, 26.12.2026, 18:49). */}
            <div className="bt-flaeche">
              {echt ? <EchteKarte /> : <MapArt mode="geo" />}
              {!echt && <button type="button" className="bt-laden" onClick={() => setEcht(true)}>{t("site.mp.karte")}</button>}
            </div>
            <div className="bt-ort">
              <span className="bt-ok"><Haken /></span>
              <span><b>Büro am Stadtpark</b><small>{t("site.schutz.g.ok")}</small></span>
              <em>12 m</em>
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
            <div className="pk">
              <div className="pk-kopf"><span>{t("site.schutz.g.aven")}</span><em><Schloss />{t("site.schutz.g.lock")}</em></div>
              <div className="pk-tag">
                <div className="pk-spur"><i className="pk-a" /><i className="pk-p" /><i className="pk-b" /></div>
                <div className="pk-skala"><span>06:02</span><span>09:30</span><span>14:02</span></div>
              </div>
              <ol className="pk-liste">
                {log.map(([z, k, o], n) => (
                  <li key={z} className={`pk-r pk-r${n} is-${k}`}>
                    <span className="pk-ic"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">{k === "start" ? <path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.4-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6z" /> : k === "pause" ? <><rect x="6.5" y="5" width="4" height="14" rx="1.4" /><rect x="13.5" y="5" width="4" height="14" rx="1.4" /></> : <rect x="6" y="6" width="12" height="12" rx="2.6" />}</svg></span>
                    <span className="pk-rt"><b>{t(`site.schutz.g.${k}`)}</b><small>{o}</small></span>
                    <time>{z}</time>
                  </li>
                ))}
              </ol>
              <div className="pk-fuss">
                <span className="pk-sum"><small>{t("site.schutz.g.zeit")}</small><b>7 h 30 min</b></span>
                <span className="pk-kette"><svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 8.5 6.5 11.5 12.5 5" /></svg>{t("site.schutz.g.kette")}<code>a3f9 · 7c21 · e04b</code></span>
              </div>
            </div>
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

        {/* Die App auf dem Handy: echte Ansichten in einem gezeichneten Gehäuse */}
        <article className="bt-box bt-handy">
          <div className="bt-tx">
            <h3>{t("site.bt.h.t")}</h3>
            <p>{t("site.bt.h.p")}</p>
            <Link href="/download" className="bt-link">{t("site.bt.h.link")}<Pfeil /></Link>
          </div>
          <div className="bt-vis bt-ein" aria-hidden>
            <i className="mu mu-himmel" />
            <Iphone src="/media/handy/heute.webp" />
            <span className="bt-push bt-ein-push"><i className="bt-push-logo" /><span><b>Stundello</b><small>{t("site.schutz.g.start")} · Praxis Dr. Sommer · 10:00</small></span></span>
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
