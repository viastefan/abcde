"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import AppSzene from "./AppSzene";
import PreisText from "./PreisText";
import BuehneApp from "./BuehneApp";

/**
 * Drei Themen im Scroll-Bereich (Stefan, 15.12.2026, 21:36): links die große
 * Überschrift und darunter die Themen. Alle Titel stehen immer da, nur das
 * aktive zeigt seinen Text. Beim Scrollen wechselt das Thema, ein Klick springt
 * dorthin, rechts steht die passende App-Grafik. Der ganze Abschnitt liegt auf
 * einem dezenten Apple-Grau.
 */
type Thema = { id: string; doc: string; tab?: string; section?: string };

const ADMIN: Thema[] = [
  { id: "live", doc: "standort", tab: "admin" },
  { id: "material", doc: "", section: "materials" },
  { id: "zettel", doc: "stundenzettel", tab: "timesheet" },
];
const AUFTRAGNEHMER: Thema[] = [
  { id: "schicht", doc: "schicht-starten", tab: "home" },
  { id: "aufgaben", doc: "" },
  { id: "melden", doc: "" },
];

export function SiteBuehnen() {
  return (
    <div id="funktionen" className="scroll-mt-28">
      <BuehneApp k="admin" ids={ADMIN.map((x) => x.id)} phones={["kalender", "admin-heute"]} />
      <BuehneApp k="worker" ids={AUFTRAGNEHMER.map((x) => x.id)} phones={["aufgaben", "fortschritt"]} />
    </div>
  );
}

export default function SiteSzenen() {
  return (
    <div className="sz-wrap">
      <PreisText />

    </div>
  );
}

function Block({ themen: THEMEN, k }: { themen: Thema[]; k: "admin" | "worker" }) {
  const { t } = useT();
  const box = useRef<HTMLElement>(null);
  const [aktiv, setAktiv] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let raf = 0;
    const pruefen = () => {
      raf = 0;
      if (window.matchMedia("(max-width: 860px)").matches) return;
      const r = el.getBoundingClientRect();
      const weg = el.offsetHeight - window.innerHeight;
      if (weg <= 0) return;
      const p = Math.min(0.9999, Math.max(0, -r.top / weg));
      setAktiv(Math.floor(p * THEMEN.length));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(pruefen); };
    pruefen();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const waehlen = useCallback((i: number) => {
    setAktiv(i);
    const el = box.current;
    if (!el || window.matchMedia("(max-width: 860px)").matches) return;
    const weg = el.offsetHeight - window.innerHeight;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + weg * ((i + 0.5) / THEMEN.length), behavior: "smooth" });
  }, []);

  return (
    <>
      <section ref={box} className={k === "worker" ? "sz sz-spiegel" : "sz"} data-thema={aktiv} style={{ height: `${THEMEN.length * 48 + 52}vh` }} aria-label={t(`site.szenen.${k}.h2a`)}>
        <div className="sz-stick">
          <div className="sz-in">
            <h2 className="sz-h">
              {t(`site.szenen.${k}.h2a`).replace(/\.$/, "")}.
              {k === "worker" && (
                <svg className="sz-funk" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M20 6c1.2 8 3.8 10.6 12 12-8.2 1.4-10.8 4-12 12-1.2-8-3.8-10.6-12-12 8.2-1.4 10.8-4 12-12z" />
                  <path d="M37 27c.6 4 1.9 5.3 6 6-4.1.7-5.4 2-6 6-.6-4-1.9-5.3-6-6 4.1-.7 5.4-2 6-6z" />
                  <path d="M9 31c.4 2.6 1.2 3.4 4 4-2.8.6-3.6 1.4-4 4-.4-2.6-1.2-3.4-4-4 2.8-.6 3.6-1.4 4-4z" />
                </svg>
              )}
              <span>{t(`site.szenen.${k}.h2b`)}</span>
            </h2>
            <div className="sz-left">
              <ul className="sz-list">
                {THEMEN.map((s, i) => (
                  <li key={s.id} className={i === aktiv ? "is-on" : ""}>
                    <button type="button" className="sz-titel" onClick={() => waehlen(i)} aria-expanded={i === aktiv}>
                      {t(`site.szene.${s.id}`)}
                    </button>
                    <div className="sz-body">
                      <div>
                        <p className="sz-p">{t(`site.szene.${s.id}.p`).split("**").map((x, j) => (j % 2 ? <b key={j}>{x}</b> : x))}</p>
                        {s.doc && (
                          <Link href={`/docs/${s.doc}`} className="site-arrow-link" tabIndex={i === aktiv ? 0 : -1}>
                            {t("site.szene.more")}
                            <span aria-hidden><svg width="6" height="10" viewBox="0 0 6 10" fill="none"><path d="M1 1l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                          </Link>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="sz-right">
              <AppSzene id={THEMEN[aktiv].id} />
              <div className="sz-dots" role="tablist" aria-hidden hidden={THEMEN.length < 2}>
                {THEMEN.map((x, i) => (
                  <button key={x.id} type="button" tabIndex={-1} className={i === aktiv ? "is-on" : ""} onClick={() => waehlen(i)} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
