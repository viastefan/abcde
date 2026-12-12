"use client";

import { useState } from "react";

/**
 * Spielbare Demo (Stefans Richtungs-Entscheidung, 13:50 Uhr):
 * Die ECHTE App läuft im Geräte-Rahmen — gestartet wird erst per
 * Tipp (keine Session vorher). Eingebettet wird nur /demo-start
 * (Demo-Sitzung); die Middleware erlaubt Framing ausschließlich
 * für Demo-Sitzungen auf der eigenen Domain — die echte App bleibt
 * per X-Frame-Options/CSP geschützt.
 */
function DemoPunkt({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-white">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 12.5l5 5L20 6.5" />
        </svg>
      </span>
      {children}
    </li>
  );
}

export default function DemoPlay() {
  const [started, setStarted] = useState(false);
  const [round, setRound] = useState(0);

  return (
    <section id="demo" className="scroll-mt-28 pb-16 pt-14 sm:pb-24 sm:pt-20">
      <div className="grid items-center gap-12 md:grid-cols-2 md:gap-16">
        <div>
          <h2 className="text-4xl font-bold leading-[1.0] tracking-tight sm:text-5xl">
            Nicht anschauen. Ausprobieren.
          </h2>
          <p className="mt-5 max-w-md text-[17px] leading-[1.5] text-soft">
            Das ist die echte Schifta-App — Schicht starten, Aufgaben abhaken, Chat öffnen.
            Ohne Registrierung, ohne Download.
          </p>
          <ul className="mt-7 flex flex-col gap-3 text-[15.5px] font-medium">
            <DemoPunkt>Als Inhaber (Admin) einsteigen — Team, Zeiten, Fortschritt</DemoPunkt>
            <DemoPunkt>Aufgaben öffnen und Bereiche abhaken</DemoPunkt>
            <DemoPunkt>Unten ins Feld schreiben — die KI antwortet</DemoPunkt>
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                setStarted(true);
                setRound((r) => r + 1);
              }}
              className="rounded-full bg-primary px-5 py-2.5 text-[15px] font-semibold text-white transition hover:bg-primary/85"
            >
              {started ? "Demo neu starten" : "Demo starten"}
            </button>
            <a
              href="/demo-start"
              className="rounded-full bg-inkfix px-5 py-2.5 text-[15px] font-semibold text-paperfix transition hover:bg-inkfix/85"
            >
              Demo im Vollbild öffnen
            </a>
          </div>
          <p className="mt-5 text-[13px] font-medium text-faint">
            Demo-Daten sind Beispiele und werden regelmäßig zurückgesetzt.
          </p>
        </div>
        <div className="mx-auto w-full max-w-[330px]">
          <div className="relative aspect-[9/19] overflow-hidden rounded-[44px] bg-inkfix p-[10px] shadow-2xl">
            <div className="relative h-full w-full overflow-hidden rounded-[36px] bg-paper">
              {started ? (
                <iframe
                  key={round}
                  src="/demo-start"
                  title="Schifta Live-Demo"
                  className="h-full w-full border-0"
                  allow="geolocation; camera; fullscreen"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setStarted(true)}
                  className="flex h-full w-full flex-col items-center justify-center gap-4 bg-primary-faint px-6 text-center"
                  aria-label="Demo starten"
                >
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-white">
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                      <path d="M8 5.5v13l11-6.5z" />
                    </svg>
                  </span>
                  <span className="text-[17px] font-bold tracking-tight text-ink">Tippen und losspielen</span>
                  <span className="text-[13.5px] font-medium text-soft">
                    Die echte App startet hier im Rahmen — als Inhaber-Demo.
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
