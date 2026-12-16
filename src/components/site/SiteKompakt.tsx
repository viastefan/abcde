"use client";

import Link from "next/link";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import Iris from "@/components/Iris";
import SiteSchutz from "./SiteSchutz";
import { useInView } from "./useInView";

/**
 * Nach dem Aven-Slider (Stefan, 16.12.2026): zuerst "Zeiten, die stimmen" (Standortprüfung, Protokoll,
 * Lohn im Vertrag), dann nebeneinander Marktplatz und Umzug aus der alten App, jeweils mit einer
 * lebendigen Zeichnung aus der App ohne Kasten dahinter. Beispieldaten.
 */
const Haken = () => (
  <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>
);

function Jobs() {
  const { t } = useT();
  const [an, setAn] = useState(false);
  const jobs = [
    { n: "Praxis am Stadtpark", z: t("site.kp.j1") },
    { n: "Kita Sonnenhof", z: t("site.kp.j2") },
  ];
  return (
    <div className="kp-vis kp-jobs" aria-hidden>
      {jobs.map((j, i) => (
        <div key={j.n} className="kp-c kp-job" style={{ ["--n" as string]: i }}>
          <span className="kp-ct"><b>{j.n}</b><small>{j.z}</small></span>
          {i === 0
            ? <button type="button" tabIndex={-1} className={`kp-take${an ? " is-on" : ""}`} onClick={() => setAn((x) => !x)}><em>{t("site.kp.take")}</em><em><Haken />{t("site.kp.taken")}</em></button>
            : <span className="kp-take kp-take-auto"><em>{t("site.kp.take")}</em><em><Haken />{t("site.kp.taken")}</em></span>}
        </div>
      ))}
    </div>
  );
}

function Umzug() {
  const { t } = useT();
  const files = ["Team.xlsx", "Objekte.pdf", "Dienstplan.jpg"];
  const eintr = ["Ana Kovač", "Praxis am Stadtpark", "Mo 06:00–09:30"];
  return (
    <div className="kp-vis kp-um" aria-hidden>
      <div className="kp-files">
        {files.map((f, i) => <span key={f} className="kp-c kp-file" style={{ ["--n" as string]: i }}>{f}</span>)}
      </div>
      <div className="kp-iris"><Iris state="reasoning" size={54} tone="blau" /><small>{t("site.kp.liest")}</small></div>
      <div className="kp-ents">
        {eintr.map((e, i) => <span key={e} className="kp-c kp-ent" style={{ ["--n" as string]: i }}><i><Haken /></i>{e}</span>)}
      </div>
    </div>
  );
}

export default function SiteKompakt() {
  const { t } = useT();
  const { ref, visible } = useInView<HTMLElement>(0.25);
  return (
    <>
      <SiteSchutz />
      <section ref={ref} className={`kp kp-zwei${visible ? " is-sicht" : ""}`} aria-label={t("site.mp.h")}>
        <div className="kp-in kp-duo">
          <div className="kp-card">
            <h3>{t("site.mp.h")}</h3>
            <Jobs />
            <Link href="/marktplatz" prefetch className="kp-btn">{t("site.mp.more")}</Link>
          </div>
          <div className="kp-card">
            <h3>{t("site.uz.h2a")} <span>{t("site.uz.h2b")}</span></h3>
            <Umzug />
            <Link href="/wechsel" prefetch className="kp-btn">{t("site.uz.btn")}</Link>
          </div>
        </div>
      </section>
    </>
  );
}
