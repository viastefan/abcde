"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * KI-Vorstellung (Stefan, 16.12.2026): Abschnittsstil wie Welt/Admin (Überschrift, ein Absatz),
 * darunter drei klickbare Motion-Ausschnitte aus der mobilen App: Sagen, Prüfen, Bestätigen.
 * Die aktive Szene spielt ihre Animation, bis zum ersten Klick wechselt sie von selbst.
 * Alle Texte kommen aus den vorhandenen Schlüsseln der Stundello KI.
 */
const Haken = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 12.5l5 5L20 6.5" /></svg>
);

export default function KiMotion() {
  const { t } = useT();
  const box = useRef<HTMLElement>(null);
  const [aktiv, setAktiv] = useState(0);
  const [eigen, setEigen] = useState(false);
  const [sicht, setSicht] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setSicht(e.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!sicht || eigen) return;
    const id = window.setInterval(() => setAktiv((a) => (a + 1) % 3), 6500);
    return () => window.clearInterval(id);
  }, [sicht, eigen]);

  const waehlen = (i: number) => { setEigen(true); setAktiv(i); };

  const szene = (i: number) => {
    if (i === 0) {
      return (
        <div className="km-scr">
          <p className="km-lbl">{t("site.ki.c.you")}</p>
          <p className="km-bub km-type"><span>{t("site.ki.c.say")}</span></p>
          <p className="km-lbl km-late">{t("site.ki.c.iris")}</p>
          <div className="km-vor km-late">
            <b>{t("site.ki.c.who")}</b>
            <span>{t("site.ki.c.time")}</span>
            <span>{t("site.ki.c.place")}</span>
          </div>
        </div>
      );
    }
    if (i === 1) {
      return (
        <div className="km-scr">
          <p className="km-lbl">{t("site.ki.c.checks")}</p>
          <ul className="km-chk">
            {[1, 2, 3, 4].map((n) => (
              <li key={n} style={{ ["--n" as string]: n }}><i><Haken /></i>{t(`site.ki.c.chk${n}`)}</li>
            ))}
          </ul>
        </div>
      );
    }
    return (
      <div className="km-scr">
        <span className="km-btn">{t("site.ki.c.confirm")}</span>
        <p className="km-lbl km-late">{t("site.ki.c.sees")}</p>
        <div className="km-push km-late">
          <b>{t("site.ki.c.newShift")}</b>
          <span>{t("site.ki.c.tomorrow")}</span>
          <span>{t("site.ki.c.place")}</span>
        </div>
      </div>
    );
  };

  return (
    <section ref={box} className="km" aria-label={t("site.ki.title")}>
      <h2 className="km-h">
        {t("site.ki.title")}.
        <span>{t("site.ki.h1")}</span>
      </h2>
      <p className="km-big">{t("site.ki.lead")}</p>
      <div className="km-row" role="tablist">
        {[1, 2, 3].map((n, i) => (
          <button
            key={n}
            type="button"
            role="tab"
            aria-selected={aktiv === i}
            className={`km-card${aktiv === i ? " is-on" : ""}`}
            onClick={() => waehlen(i)}
          >
            <span className="km-stage" aria-hidden>{szene(i)}</span>
            <span className="km-step">{t(`site.ki.step${n}`)}</span>
            <span className="km-ct">{t(`site.ki.s${n}.h`)}</span>
            <span className="km-cp">{t(`site.ki.s${n}.p`)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
