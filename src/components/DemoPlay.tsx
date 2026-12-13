"use client";

import { useState } from "react";

/**
 * Beweis (Website-Umbau 13.12.2026): die echte App im Geräte-Rahmen,
 * gestartet erst per Tipp. Ein Gedanke, eine Taste. Eingebettet wird nur
 * /demo-start (Demo-Sitzung); die Middleware erlaubt Framing nur dafür.
 */
export default function DemoPlay() {
  const [started, setStarted] = useState(false);
  const [round, setRound] = useState(0);
  const start = () => {
    setStarted(true);
    setRound((r) => r + 1);
  };

  return (
    <section id="demo" className="scroll-mt-28 py-20 sm:py-32">
      <div className="grid items-center gap-12 md:grid-cols-2 md:gap-16">
        <div>
          <h2>Nicht anschauen. Ausprobieren.</h2>
          <p className="mt-5 max-w-md text-soft">
            Das ist die echte App. Schicht starten, Bereiche abhaken, der KI schreiben. Ohne Konto, ohne Download.
          </p>
          <button
            type="button"
            onClick={start}
            className="site-btn mt-8 inline-flex h-12 items-center rounded-full px-6 text-[16px] font-bold transition"
          >
            {started ? "Demo neu starten" : "Demo starten"}
          </button>
        </div>
        <div className="site-keep mx-auto w-full max-w-[330px]">
          <div className="relative aspect-[9/19] overflow-hidden rounded-[44px] bg-inkfix p-[10px]">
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
                  onClick={start}
                  className="block h-full w-full"
                  aria-label="Demo starten"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/screens/admin-heute.png"
                    alt="Startseite der Schifta-App für Inhaber"
                    className="h-full w-full object-cover object-top"
                    loading="lazy"
                  />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
