"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Iris from "@/components/Iris";
import { useT } from "@/lib/i18n/client";
import { splitLead } from "@/lib/splitLead";
import { useInView } from "./useInView";

/**
 * Unterseite „KI“ im neuen Stil (Stefan, 17.12.2026): ruhig, sehr kräftige Schrift,
 * Flächen statt Linien, ein Gedanke je Abschnitt. Aven ist die KI; die Seite
 * spricht Aven nie mit einem Fürwort an. Reihenfolge: Kopf, Aven (AvenIntro),
 * Woche, Fähigkeiten, Sicherheit, Tarife.
 */


/** Was Aven kann, als wechselnde Zeile im Kopf (Stefan, 18.12.2026): Aven spricht selbst. */
const KANN: Record<string, string[]> = {
  de: ["Ich plane deine Woche aus einem Satz.", "Ich achte auf Konflikte, Pausen und Urlaub.", "Ich finde Ersatz, wenn jemand ausfällt.", "Ich bereite Stundenzettel und Lohn-Export vor.", "Ich warte immer auf dein Ja."],
  en: ["I plan your week from one sentence.", "I watch for conflicts, breaks and leave.", "I find cover when someone drops out.", "I prepare timesheets and payroll export.", "I always wait for your yes."],
  pl: ["Planuję tydzień z jednego zdania.", "Pilnuję konfliktów, przerw i urlopów.", "Znajduję zastępstwo, gdy ktoś wypada.", "Przygotowuję karty czasu i eksport płac.", "Zawsze czekam na Twoje tak."],
  ru: ["Я планирую неделю по одной фразе.", "Я слежу за конфликтами, перерывами и отпусками.", "Я нахожу замену, если кто-то выпал.", "Я готовлю табели и выгрузку зарплат.", "Я всегда жду твоего «да»."],
};

export function KiKopf() {
  const { t, lang } = useT();
  const saetze = KANN[lang] ?? KANN.de;
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setI((x) => (x + 1) % saetze.length), 2800);
    return () => window.clearInterval(id);
  }, [saetze.length]);
  return (
    <section className="kx kx-kopf kx-kopf-neu">
      <h1 className="kx-hallo">{t("site.aven.h1")}</h1>
      <div className="kx-kann" aria-live="polite">
        <span className="kx-kann-iris" aria-hidden><Iris state="reasoning" size={26} tone="blau" /></span>
        <span className="kx-kann-tx" key={i}>{saetze[i]}</span>
      </div>
    </section>
  );
}

export function KiWoche({ tarif }: { tarif: string }) {
  const { t } = useT();
  const { ref, seen } = useInView<HTMLDivElement>(0.3);
  const tage = t("site.kx.days").split(",");
  return (
    <section className="kx kx-sec">
      <div ref={ref} className="kx-wk">
        <div className="kx-wk-tx">
          <h2 className="kx-h kx-h-s">{splitLead(t("site.kx.wk.h"))}</h2>
          <p className="kx-p">{t("site.kx.wk.p")}</p>
          <p className="kx-note">{t("site.ki.wk.note", { tarif })}</p>
        </div>
        <div className={`kx-wk-art${seen ? " is-on" : ""}`} aria-hidden>
          <div className="kx-days">
            {tage.map((d, i) => (
              <div key={d} className="kx-day" style={{ ["--i" as string]: i }}>
                <span>{d}</span>
                <i />
                <i />
                {i !== 3 && <i />}
              </div>
            ))}
          </div>
          <span className="kx-auto">{t("site.ki.wk.btn")}</span>
        </div>
      </div>
    </section>
  );
}

const FAEHIG = [
  { n: 1, ico: "kalender", p: "site.kx.ab1.p" },
  { n: 2, ico: "aufgaben", p: "site.ki.ab2.p" },
  { n: 3, ico: "chat", p: "site.kx.ab3.p" },
  { n: 4, ico: "dokumente", p: "site.ki.ab4.p" },
  { n: 5, ico: "team", p: "site.ki.ab5.p" },
];

export function KiFaehig() {
  const { t } = useT();
  return (
    <section className="kx kx-sec">
      <h2 className="kx-h kx-h-mitte">{splitLead(t("site.kx.ab.h"))}</h2>
      <div className="kx-grid">
        {FAEHIG.map((a) => (
          <article key={a.n} className={`kx-tile kx-tile-${a.n}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/icons3d/bunt/${a.ico}.png`} alt="" width={56} height={56} draggable={false} />
            <h3>{t(`site.ki.ab${a.n}.h`)}</h3>
            <p>{t(a.p)}</p>
            {a.n === 1 && (
              <div className="kx-scene" aria-hidden>
                <span className="kx-q">{t("site.aven.s.q")}</span>
                <div className="kx-r">
                  <b>{t("site.aven.s.r")}</b>
                  <div className="kx-ck">
                    <i>{t("site.aven.s.c1")}</i>
                    <i>{t("site.aven.s.c2")}</i>
                    <i>{t("site.aven.s.c3")}</i>
                  </div>
                  <span className="kx-ok">{t("site.aven.s.ok")}</span>
                </div>
              </div>
            )}
            {a.n === 5 && (
              <div className="kx-chips" aria-hidden>
                <span>{t("site.ki.ab5.q1")}</span>
                <span>{t("site.ki.ab5.q2")}</span>
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

const SICHER = [
  { n: 1, ico: "freigabe" },
  { n: 2, ico: "kontrolle" },
  { n: 3, ico: "schluessel" },
  { n: 4, ico: "wunsch" },
];

export function KiSicher() {
  const { t } = useT();
  return (
    <section className="kx kx-sec">
      <div className="kx-sicher">
        <h2 className="kx-h kx-h-s">{t("site.sec.h")} <span className="lead-soft">{t("site.sec.lead")}</span></h2>
        <div className="kx-sgrid">
          {SICHER.map((s) => (
            <article key={s.n} className="kx-stile">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/icons3d/bunt/${s.ico}.png`} alt="" width={48} height={48} draggable={false} />
              <h3>{t(`site.sec.c${s.n}.h`)}</h3>
              <p>{t(`site.sec.c${s.n}.p`)}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function KiTarife({ preise }: { preise: { free: string; team: string; ultra: string; teamP: string; ultraP: string } }) {
  const { t } = useT();
  const karten = [
    { id: "free", name: preise.free, preis: "0 €", sub: t("site.kx.tf.forever"), chip: t("site.kx.tf.c0"), text: t("site.kx.tf.free"), aus: true },
    { id: "team", name: preise.team, preis: preise.teamP, sub: t("site.kx.tf.per"), chip: t("site.kx.tf.c1"), text: t("site.kx.tf.team"), top: true },
    { id: "ultra", name: preise.ultra, preis: preise.ultraP, sub: t("site.kx.tf.per"), chip: t("site.kx.tf.c2"), text: t("site.kx.tf.ultra") },
  ];
  return (
    <section className="kx kx-sec">
      <h2 className="kx-h kx-h-mitte">{splitLead(t("site.kx.tf.h"))}</h2>
      <div className="kx-tf">
        {karten.map((c) => (
          <article key={c.id} className={`kx-tfc${c.top ? " is-top" : ""}${c.aus ? " is-aus" : ""}`}>
            <span className="kx-tfc-chip">{c.chip}</span>
            <b className="kx-tfc-n">{c.name}</b>
            <div className="kx-tfc-p"><strong>{c.preis}</strong><small>{c.sub}</small></div>
            <p>{c.text}</p>
          </article>
        ))}
      </div>
      <div className="kx-tf-link">
        <Link href="/preise" className="site-arrow-link">{t("site.kx.tf.all")} <span aria-hidden>→</span></Link>
      </div>
    </section>
  );
}
