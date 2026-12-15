"use client";

import Iris from "./Iris";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useT } from "@/lib/i18n/client";

/**
 * Hero-Bühne (Stefan, 15.12.2026, 20:50 Uhr): zwei kleine Container
 * nebeneinander. Links das Erklärvideo („so läuft Schifta"), rechts das
 * Dashboard. Ein Klick öffnet den Container groß in einem animierten Pop-up.
 */
export default function HeroCards({ lead }: { lead?: ReactNode }) {
  const { t } = useT();
  const [open, setOpen] = useState<null | "video" | "dash">(null);
  const [shown, setShown] = useState(false);
  const video = useRef<HTMLVideoElement>(null);

  function show(k: "video" | "dash") {
    setOpen(k);
    requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
  }
  function close() {
    setShown(false);
    window.setTimeout(() => setOpen(null), 260);
  }

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", esc);
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    if (open === "video") void video.current?.play().catch(() => undefined);
    return () => {
      window.removeEventListener("keydown", esc);
      document.documentElement.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <>
      <div className="hero-split">
        <div className="hero-lead">
          {lead}
          <button type="button" className="hero-card is-video" onClick={() => show("video")} aria-label={t("site.hero.clipPlay")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <span className="hc-thumb" aria-hidden>
              <img className="hc-mac" src="/media/probieren/lead-mac.jpg" alt="" fetchPriority="high" />
              <img className="hc-ph" src="/media/probieren/worker-handy.jpg" alt="" />
            </span>
            <span className="hero-card-cap">
              <span className="hero-card-play" aria-hidden>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z" /></svg>
              </span>
              {t("site.hero.clip")}
            </span>
          </button>
        </div>
        <button type="button" className="mac-scene" onClick={() => show("dash")} aria-label={t("site.hero.try")}>
          <span className="mac-aven" aria-hidden><Iris size={30} tone="farben" state="thinking" /><span>{t("site.hero.aven")}</span></span>
          <span className="mac">
            <span className="mac-lid">
              <span className="mac-screen">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/media/probieren/lead-mac.jpg" alt="" width={1600} height={1000} fetchPriority="high" />
              </span>
            </span>
            <span className="mac-base"><span className="mac-notch" /></span>
          </span>
          <span className="mac-desk" aria-hidden />
        </button>
      </div>

      {open &&
        createPortal(
          <div className={`hero-pop ${shown ? "is-in" : ""}`} role="dialog" aria-modal="true" onClick={close}>
            <div className={`hero-pop-box ${open === "dash" ? "is-dash" : ""}`} onClick={(e) => e.stopPropagation()}>
              {open === "video" ? (
                <video ref={video} poster="/media/erklaer/poster.jpg" controls playsInline preload="auto">
                  <source src="/media/erklaer/schifta-erklaert.mp4" type="video/mp4" />
                </video>
              ) : (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/media/probieren/lead-mac.jpg" alt="" width={1600} height={1000} />
                  <Link href="/probieren" className="hero-ap-btn is-dark hero-pop-go">{t("site.hero.try")} <span aria-hidden>›</span></Link>
                </>
              )}
              <button type="button" onClick={close} aria-label={t("site.nav.menuClose")} className="hero-pop-x">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
