"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import DachKarte from "./DachKarte";
import { useT } from "@/lib/i18n/client";

/**
 * Kleiner Knopf mit Mini-Karte („Einzugsgebiet"). Mouseover zeigt eine kleine
 * Vorschau, Klick öffnet die große animierte Karte als Pop-up (wie die
 * Hero-Pop-ups). Schließen mit Klick daneben, X oder Esc.
 */
export default function EinzugsButton() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const [tip, setTip] = useState(false);

  // Am Handy ein Blatt von unten: am Griff (oder Kopf) greifen und nach unten ziehen schließt es.
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; at: number; dy: number } | null>(null);
  const grab = (e: React.PointerEvent) => {
    if (window.matchMedia("(min-width: 761px)").matches || (e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, at: e.timeStamp, dy: 0 };
    if (box.current) box.current.style.transition = "none";
  };
  const pull = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !box.current) return;
    const raw = e.clientY - d.y;
    d.dy = raw < 0 ? raw * 0.15 : raw;
    box.current.style.transform = `translateY(${d.dy}px)`;
  };
  const drop = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !box.current) return;
    box.current.style.transition = "";
    const fast = d.dy / Math.max(1, e.timeStamp - d.at) > 0.55;
    if (d.dy > 120 || (d.dy > 24 && fast)) close();
    box.current.style.transform = "";
  };

  function show() {
    setTip(false);
    setOpen(true);
    requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
  }
  function close() {
    setShown(false);
    window.setTimeout(() => setOpen(false), 260);
  }
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", esc);
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.documentElement.style.overflow = prev;
    };
  }, [open]);

  return (
    <>
      <span className="ez-wrap" onMouseEnter={() => window.matchMedia("(hover: hover)").matches && !open && setTip(true)} onMouseLeave={() => setTip(false)}>
        <button type="button" className="ez-btn" onClick={show} aria-haspopup="dialog">
          <span className="ez-mini" aria-hidden><DachKarte mini labels={false} /></span>
          {t("site.welt.gebiet")}
        </button>
        {tip && !open && (
          <span className="ez-tip" aria-hidden>
            <DachKarte labels={false} />
            <b>{t("site.gebiet.h")}</b>
          </span>
        )}
      </span>
      {open &&
        createPortal(
          <div className={`hero-pop ez-pop ${shown ? "is-in" : ""}`} role="dialog" aria-modal="true" aria-label={t("site.gebiet.h")} onClick={close}>
            <div ref={box} className="hero-pop-box ez-box" onClick={(e) => e.stopPropagation()}>
              <div className="ez-grip" aria-hidden onPointerDown={grab} onPointerMove={pull} onPointerUp={drop} onPointerCancel={drop}><i /></div>
              <div className="ez-text" onPointerDown={grab} onPointerMove={pull} onPointerUp={drop} onPointerCancel={drop}>
                <h3>{t("site.gebiet.h")}</h3>
                <p>{t("site.gebiet.p")}</p>
                <ul className="ez-leg">
                  <li><i className="is-de" />{t("site.gebiet.de")}</li>
                  <li><i className="is-at" />{t("site.gebiet.at")}</li>
                  <li><i className="is-ch" />{t("site.gebiet.ch")}</li>
                </ul>
              </div>
              <div className="ez-map"><DachKarte /></div>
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
