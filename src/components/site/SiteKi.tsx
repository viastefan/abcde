"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import Iris from "../Iris";

/**
 * Schifta KI auf der Website (Stefan, 13.12.2026, 19:05 Uhr): Mittig
 * vorgestellt, drei Szenen wechseln beim Scrollen — Sagen, Prüfen,
 * Bestätigen. Die Bühne bleibt am Desktop stehen, Farbe und Tiefe
 * wandern mit; am Handy stehen die drei Szenen untereinander.
 * Alles hier ist gebaut: Satz-Eingabe im Kalender, Prüfung auf
 * Abwesenheit/Doppel-Buchung/Ruhezeit, Einteilen erst nach Bestätigung.
 */
function useStep(ref: React.RefObject<HTMLElement | null>) {
  const [p, setP] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const on = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight;
      setP(total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0);
    };
    const sched = () => {
      if (!raf) raf = requestAnimationFrame(on);
    };
    on();
    window.addEventListener("scroll", sched, { passive: true });
    window.addEventListener("resize", sched);
    return () => {
      window.removeEventListener("scroll", sched);
      window.removeEventListener("resize", sched);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ref]);
  return p;
}

function Scene({ step }: { step: number }) {
  const { t } = useT();
  return (
    <div className="ki-phone" data-step={step}>
      <div className="ki-say">
        <span className="ki-say-lbl">{t("site.ki.c.you")}</span>
        <span className="ki-say-txt">
          {t("site.ki.c.say")}
          <i className="ki-caret" aria-hidden />
        </span>
      </div>
      <div className="ki-card">
        <div className="ki-card-head">
          <Iris state={step === 1 ? "thinking" : "idle"} tone="farben" size={26} />
          <span>{t("site.ki.c.iris")}</span>
        </div>
        <div className="ki-shift">
          <span className="ki-bar" />
          <div>
            <b>{t("site.ki.c.place")}</b>
            <span>
              {t("site.ki.c.who")} · {t("site.ki.c.time")}
            </span>
          </div>
        </div>
        <ul className="ki-checks">
          {[1, 2, 3, 4].map((n) => (
            <li key={n} style={{ transitionDelay: `${n * 110}ms` }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
              {t(`site.ki.c.chk${n}`)}
            </li>
          ))}
        </ul>
        <span className="ki-confirm">{t("site.ki.c.confirm")}</span>
      </div>
      <div className="ki-push">
        <span className="ki-push-dot" />
        <div>
          <b>{t("site.ki.c.newShift")}</b>
          <span>
            {t("site.ki.c.place")} · {t("site.ki.c.tomorrow")}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function SiteKi({ more = true }: { more?: boolean }) {
  const { t } = useT();
  const wrap = useRef<HTMLDivElement>(null);
  const p = useStep(wrap);
  const step = p < 0.34 ? 0 : p < 0.67 ? 1 : 2;
  const steps = [1, 2, 3];
  return (
    <section className="ki-sec site-keep" aria-labelledby="ki-h">
      <div ref={wrap} className="ki-wrap">
        <div className="ki-stick">
          <div className={`ki-bg ki-bg-${step}`} aria-hidden />
          <div className="ki-grid">
            <div className="ki-text">
              <h2 id="ki-h" className="ki-title">
                <Iris state="idle" tone="farben" size={40} />
                {t("site.ki.title")}
              </h2>
              <ol className="ki-steps">
                {steps.map((n, i) => (
                  <li key={n} className={i === step ? "is-on" : i < step ? "is-past" : ""}>
                    <span className="ki-steps-n">{t(`site.ki.step${n}`)}</span>
                    <h3>{t(`site.ki.s${n}.h`)}</h3>
                    <p>{t(`site.ki.s${n}.p`)}</p>
                  </li>
                ))}
              </ol>
              {more && (
                <Link href="/ki" className="ki-more">
                  {t("site.ki.more")}
                  <span aria-hidden>→</span>
                </Link>
              )}
            </div>
            <div className="ki-stage">
              <Scene step={step} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
