"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Szenen (Stefan, 13.12.2026): je Abschnitt ein großer Satz und ein
 * Ausschnitt aus der echten App zum Antippen. Kein kleiner Text. Die
 * Clips sind Aufnahmen der laufenden App (public/media/szenen), laden
 * erst beim Tipp und halten an, sobald sie aus dem Bild laufen.
 */
// Flächen (Stefan, 15.12.2026): jede Szene auf eigenem Material —
// gebürstetes Blau, Pinsel-Violett, Wasser-Grün, Kupfer, Sand (public/media/flaechen).
const SZENEN = [
  { id: "schicht", ton: "blau", doc: "schicht-starten" },
  { id: "aufgaben", ton: "violett", doc: "aufgaben-rundgaenge" },
  { id: "material", ton: "gruen", doc: "" },
  { id: "live", ton: "kupfer", doc: "standort" },
  { id: "zettel", ton: "sand", doc: "stundenzettel" },
] as const;

function Clip({ id, label }: { id: string; label: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLButtonElement>(null);
  const [on, setOn] = useState(false);
  const [used, setUsed] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || !on) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) {
          video.current?.pause();
          setOn(false);
        }
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [on]);

  const toggle = () => {
    const v = video.current;
    if (on) {
      v?.pause();
      setOn(false);
      return;
    }
    setUsed(true);
    setOn(true);
    requestAnimationFrame(() => {
      const w = video.current;
      if (!w) return;
      w.muted = true;
      void w.play().catch(() => setOn(false));
    });
  };

  return (
    <button
      ref={box}
      type="button"
      onClick={toggle}
      aria-label={label}
      aria-pressed={on}
      className="szene-phone group relative block aspect-[540/1168] w-full overflow-hidden rounded-[38px] text-left"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/media/szenen/${id}.jpg`}
        alt=""
        width={540}
        height={1168}
        loading="lazy"
        className="absolute inset-0 h-full w-full object-cover object-top"
      />
      {used && (
        <video
          ref={video}
          muted
          loop
          playsInline
          preload="auto"
          disablePictureInPicture
          tabIndex={-1}
          aria-hidden
          className="absolute inset-0 h-full w-full object-cover object-top"
        >
          <source src={`/media/szenen/${id}.mp4`} type="video/mp4" />
        </video>
      )}
      <span
        className={`szene-play absolute bottom-7 left-1/2 grid h-16 w-16 -translate-x-1/2 place-items-center rounded-full transition duration-300 group-hover:scale-110 group-active:scale-95 ${on ? "scale-75 opacity-0" : "opacity-100"}`}
        aria-hidden
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" className="ml-1">
          <path d="M8 5.5v13l11-6.5z" />
        </svg>
      </span>
    </button>
  );
}

export default function SiteSzenen() {
  const { t } = useT();
  return (
    <div id="funktionen" className="scroll-mt-28">
      {SZENEN.map((s, i) => (
        <section
          key={s.id}
          className={`szene grid items-center gap-10 py-16 sm:py-24 md:gap-14 lg:gap-20 ${i % 2 ? "md:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] md:[&>*:first-child]:order-2" : "md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]"}`}
        >
          {/* Apple-Muster (Stefan, 13.12.2026, 19:33 Uhr): neben dem Mockup
              die Überschrift, ein längerer Text und ein farbiger Text-Link. */}
          <div className="szene-copy">
            <h2 className="szene-h2">
              {t(`site.szene.${s.id}`)} <span className="lead-soft">{t(`site.szene.${s.id}.p`)}</span>
            </h2>
            {s.doc && (
              <Link href={`/docs/${s.doc}`} className="site-arrow-link">
                {t("site.szene.more")}
                <span aria-hidden>→</span>
              </Link>
            )}
          </div>
          <div className={`szene-stage flaeche flaeche-${s.ton} relative mx-auto w-full max-w-[480px] rounded-[44px] px-10 pt-10 sm:px-14 sm:pt-14`}>
            <Clip id={s.id} label={`${t("site.szene.play")}: ${t(`site.szene.${s.id}`)}`} />
          </div>
        </section>
      ))}
    </div>
  );
}
