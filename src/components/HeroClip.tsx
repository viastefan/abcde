"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n/client";

/**
 * Erklärvideo im Hero (13.12.2026): eine kleine Karte mit Vorschaubild
 * und blauer Play-Taste. Ein Tipp öffnet das Video groß; es lädt erst
 * dann. Schließen über das runde X, die Escape-Taste oder einen Tipp
 * daneben.
 */
export default function HeroClip({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const { t } = useT();

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    void video.current?.play().catch(() => undefined);
    return () => {
      window.removeEventListener("keydown", esc);
      document.documentElement.style.overflow = prev;
    };
  }, [open]);

  return (
    <div className={`hero-clip relative ${className}`}>
      <span className="hero-clip-glow" aria-hidden />
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("site.hero.clipPlay")}
        className="hero-clip-card group relative block w-full overflow-hidden rounded-[26px] text-left"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/media/erklaer/poster.jpg"
          alt=""
          width={1280}
          height={720}
          className="block aspect-video w-full object-cover"
        />
        <span className="hero-clip-play absolute left-[57%] top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full transition duration-300 group-hover:scale-110 group-active:scale-95" aria-hidden>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" className="ml-1">
            <path d="M8 5.5v13l11-6.5z" />
          </svg>
        </span>
        <span className="hero-clip-cap absolute bottom-3 left-3 rounded-full px-3.5 py-1.5 text-[14px] font-bold">
          {t("site.hero.clip")}
        </span>
      </button>

      {open &&
        createPortal(
          <div
            className="hero-clip-modal fixed inset-0 z-[90] grid place-items-center p-4 sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-label={t("site.hero.clip")}
            onClick={() => setOpen(false)}
          >
            <div className="relative w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
              <video
                ref={video}
                className="block aspect-video w-full rounded-[22px] bg-black"
                poster="/media/erklaer/poster.jpg"
                controls
                playsInline
                preload="auto"
              >
                <source src="/media/erklaer/schifta-erklaert.mp4" type="video/mp4" />
              </video>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t("site.nav.menuClose")}
                className="absolute -top-3 right-0 grid h-11 w-11 -translate-y-full place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25 active:scale-95"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
