"use client";

import { useEffect, useState } from "react";
import { PhoneShot } from "./SiteChrome";

/**
 * Antippbares App-Bild (interaktive Website): Tipp öffnet die
 * Großansicht als schwebende Karte — Schließen per Escape,
 * Klick daneben oder Schließen-Knopf.
 */
export default function ZoomShot({ src, alt }: { src: string; alt: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open ]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="block w-full cursor-zoom-in" aria-label={`${alt} — groß ansehen`}>
        <PhoneShot src={src} alt={alt} />
      </button>
      {open && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-inkfix/70 p-5 backdrop-blur-sm"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={alt}
        >
          <div className="pop-in w-full max-w-[340px]" onClick={(e) => e.stopPropagation()}>
            <PhoneShot src={src} alt={alt} />
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="mx-auto mt-4 block rounded-full bg-paper px-6 py-2.5 text-[14px] font-semibold text-ink"
            >
              Schließen
            </button>
          </div>
        </div>
      )}
    </>
  );
}
