"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Linke Bühne des Desktop-Logins (Stefan, 13.12.2026): ein MacBook mit
 * einem ECHTEN Video der laufenden App (public/media/login/app-demo.mp4,
 * aufgenommen aus der Demo, stumm, Loop). Nur ab lg sichtbar; mobil
 * bleibt die Vollbild-Bühne. Bei „Bewegung reduzieren" steht nur das
 * Standbild; schlägt das Video fehl, bleibt ebenfalls das Standbild —
 * nie ein schwarzes Loch.
 */
export default function LoginShowcase() {
  const ref = useRef<HTMLVideoElement>(null);
  const [still, setStill] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStill(true);
      return;
    }
    const v = ref.current;
    if (!v) return;
    v.muted = true;
    v.defaultMuted = true;
    v.play()?.catch(() => undefined);
  }, []);

  return (
    <div className="login-showcase relative hidden flex-col overflow-hidden lg:flex" aria-hidden>
      {/* Lichtquellen der Bühne: tiefes Blau oben, warmes Rosé unten. */}
      <span className="ls-glow ls-glow-a" />
      <span className="ls-glow ls-glow-b" />
      <div className="relative flex flex-1 items-center justify-center px-14 pt-16">
        <div className="ls-float w-full max-w-[40rem]">
          <div className="mac-lid">
            <span className="mac-cam" />
            <div className="mac-screen">
              {still ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src="/media/login/app-demo-poster.jpg" alt="" className="h-full w-full object-cover object-top" />
              ) : (
                <video
                  ref={ref}
                  src="/media/login/app-demo.mp4"
                  poster="/media/login/app-demo-poster.jpg"
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="auto"
                  onError={() => setStill(true)}
                  className="h-full w-full object-cover object-top"
                />
              )}
            </div>
          </div>
          <div className="mac-base" />
        </div>
      </div>
      {/* Werbe-Zeile unten links, dick und zweizeilig (Stefan, 13.12.2026,
          nach dem Vorbild einer Instagram-Anzeige). */}
      <div className="relative px-14 pb-14">
        <p className="font-display text-[clamp(44px,4.6vw,68px)] font-extrabold leading-[0.98] tracking-[-0.045em] text-white">
          <span className="ls-line block" style={{ animationDelay: "120ms" }}>Zeiterfassung ohne</span>
          <span className="ls-line block" style={{ animationDelay: "240ms" }}>Zettelwirtschaft.</span>
        </p>
        <p className="ls-line mt-4 text-[19px] font-medium text-white/75" style={{ animationDelay: "380ms" }}>
          Zeiten, Schichten und Objekte an einem Ort.
        </p>
      </div>
    </div>
  );
}
