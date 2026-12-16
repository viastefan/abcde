"use client";

import { useEffect, useRef, useState } from "react";
import Iris, { type IrisState } from "@/components/Iris";
import { useT } from "@/lib/i18n/client";

/**
 * Aven, die KI von Schifta (Stefan, 16.12.2026): mittige Vorstellung vor dem KI-Abschnitt.
 * Grosse Iris-Kugel (grau/weiss, nie orange), drei Zustände zum Antippen oder automatisch,
 * darunter drei ruhige Fähigkeiten. Texte in allen vier Sprachen.
 */
const ZUSTAENDE: { id: string; state: IrisState; spell: string }[] = [
  { id: "a1", state: "listening", spell: "Ja" },
  { id: "a2", state: "reasoning", spell: "Hmm" },
  { id: "a3", state: "complete", spell: "Fertig" },
];

export default function AvenIntro() {
  const { t } = useT();
  const box = useRef<HTMLElement>(null);
  const [sicht, setSicht] = useState(false);
  const [i, setI] = useState(0);
  const [eigen, setEigen] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setSicht(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!sicht || eigen) return;
    const id = window.setInterval(() => setI((x) => (x + 1) % ZUSTAENDE.length), 3600);
    return () => window.clearInterval(id);
  }, [sicht, eigen]);

  const z = ZUSTAENDE[i];
  return (
    <section ref={box} className="av" aria-label={t("site.aven.h1")}>
      <div className="av-in">
        <div className="av-ball" aria-hidden>
          <span className="av-glow" />
          <Iris state={sicht ? z.state : "idle"} size={250} tone="grau" />
        </div>
        <h2 className="av-h">{t("site.aven.h1")} <span>{t("site.aven.h2")}</span></h2>
        <p className="av-p">{t("site.aven.p")}</p>
        <ul className="av-liste">
          {ZUSTAENDE.map((x, k) => (
            <li key={x.id}>
              <button type="button" className={k === i ? "is-on" : ""} onClick={() => { setEigen(true); setI(k); }} onMouseEnter={() => { setEigen(true); setI(k); }}>
                <b>{t(`site.aven.${x.id}t`)}</b>
                <span>{t(`site.aven.${x.id}p`)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
