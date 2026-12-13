"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Live-Anpassung (Stefan, 13.12.2026): „Wenn man eine Änderung wünscht,
 * schreibt man sie einfach ins Eingabefeld und sie wird umgesetzt — im
 * Tarif dabei." Die Sektion zeigt genau das als kleinen Film: ein Wunsch
 * tippt sich ins Feld, wandert durch Eingegangen → In Arbeit → Live, und
 * die neue Funktion erscheint als Karte. Ein Wunsch nach dem anderen,
 * bei „Bewegung reduzieren" steht der fertige Zustand still.
 */

const WISHES = [
  { text: "Urlaub soll man per Foto vom Antrag einreichen können.", card: "Urlaub per Foto", sub: "Neu in Abwesenheiten" },
  { text: "Bei Glasreinigung bitte eine eigene Checkliste.", card: "Checkliste Glas", sub: "Neu in Aufgaben" },
  { text: "Der Kunde soll den Bericht am Monatsende per Mail bekommen.", card: "Monatsbericht an Kunden", sub: "Neu in Berichten" },
];

const STEPS = ["Eingegangen", "In Arbeit", "Live"];

export default function SiteLiveWunsch() {
  const [w, setW] = useState(0);
  const [typed, setTyped] = useState(0);
  const [step, setStep] = useState(-1);
  const [seen, setSeen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!seen) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wish = WISHES[w];
    if (reduce) {
      setTyped(wish.text.length);
      setStep(2);
      return;
    }
    let t: number;
    if (typed < wish.text.length) {
      t = window.setTimeout(() => setTyped((n) => n + 1), 28 + Math.random() * 40);
    } else if (step < 2) {
      t = window.setTimeout(() => setStep((s) => s + 1), step < 0 ? 650 : 1100);
    } else {
      t = window.setTimeout(() => {
        setW((x) => (x + 1) % WISHES.length);
        setTyped(0);
        setStep(-1);
      }, 3400);
    }
    return () => window.clearTimeout(t);
  }, [seen, w, typed, step]);

  const wish = WISHES[w];
  const done = step >= 2;

  return (
    <section id="live-anpassung" className="scroll-mt-28 py-20 sm:py-32">
      <div className="grid items-center gap-14 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
        <div>
          <h2 className="max-w-xl">Fehlt dir etwas? Schreib es. Wir bauen es ein.</h2>
          <p className="mt-5 max-w-lg text-[18px] leading-[1.5] text-soft">
            Live-Anpassung ist in Plus und Ultra dabei. Du tippst deinen Wunsch direkt in der App ins Feld,
            wir setzen ihn um, und er erscheint in deiner App. Ohne Aufpreis, ohne Projekt, ohne Lastenheft.
          </p>
          <ul className="mt-8 space-y-3 text-[17px] font-semibold">
            {["Ein Satz genügt, die KI macht daraus einen klaren Auftrag.", "Du siehst jederzeit, wo dein Wunsch steht.", "Ultra-Kunden kommen zuerst dran."].map((x) => (
              <li key={x} className="flex items-start gap-3">
                <span className="mt-[3px] grid h-6 w-6 shrink-0 place-items-center rounded-full bg-ink text-paper" aria-hidden>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                </span>
                {x}
              </li>
            ))}
          </ul>
        </div>

        <div ref={ref} className="site-keep relative overflow-hidden rounded-[34px] bg-fill p-5 sm:p-8" aria-label="Beispiel: ein Wunsch wird umgesetzt">
          <div aria-hidden className="lw-glow pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full" />

          {/* Eingabefeld wie in der App */}
          <div className="relative flex min-h-[64px] items-center gap-3 rounded-[24px] bg-paper px-5 py-4 shadow-[0_10px_30px_-18px_rgba(30,25,15,.35)]">
            <p className="min-w-0 flex-1 text-[17px] font-semibold leading-snug">
              {wish.text.slice(0, typed)}
              {!done && <span className="lw-caret ml-[1px] inline-block h-[1.1em] w-[2px] translate-y-[3px] bg-ink" />}
              {typed === 0 && <span className="text-soft">Was soll Schifta noch können?</span>}
            </p>
            <span
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-full transition duration-300 ${typed >= wish.text.length ? "bg-ink text-paper" : "bg-fill text-soft"}`}
              aria-hidden
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
            </span>
          </div>

          {/* Weg des Wunschs */}
          <ol className="relative mt-6 grid grid-cols-3 gap-2">
            {STEPS.map((s, i) => {
              const on = step >= i;
              const live = i === 2 && on;
              return (
                <li
                  key={s}
                  className={`rounded-[18px] px-3 py-3 text-center text-[14px] font-bold transition-all duration-500 sm:text-[15px] ${
                    live ? "lw-live text-white" : on ? "bg-ink text-paper" : "bg-paper/70 text-soft"
                  }`}
                >
                  {s}
                </li>
              );
            })}
          </ol>

          {/* Neue Funktion */}
          <div
            className={`relative mt-6 flex items-center gap-4 rounded-[24px] bg-paper p-5 transition-all duration-700 ${
              done ? "translate-y-0 opacity-100 blur-0" : "translate-y-3 opacity-0 blur-[6px]"
            }`}
          >
            <span className="lw-live grid h-12 w-12 shrink-0 place-items-center rounded-[16px] text-white" aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l2.4 5 5.6.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.6-.8z" /></svg>
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[18px] font-bold tracking-tight">{wish.card}</p>
              <p className="text-[15px] font-semibold text-soft">{wish.sub}</p>
            </div>
            <span className="lw-live shrink-0 rounded-full px-3 py-1 text-[14px] font-bold text-white">Live</span>
          </div>
        </div>
      </div>
    </section>
  );
}
