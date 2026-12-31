"use client";

import Spitze from "@/components/site/Spitze";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import Iris from "../Iris";

/**
 * Stundello KI auf der Website (Stefan, 13.12.2026, 19:05 Uhr): Mittig
 * vorgestellt, drei Szenen wechseln beim Scrollen — Sagen, Prüfen,
 * Bestätigen. Die Bühne bleibt am Desktop stehen, Farbe und Tiefe
 * wandern mit; am Handy stehen die drei Szenen untereinander.
 * Alles hier ist gebaut: Satz-Eingabe im Kalender, Prüfung auf
 * Abwesenheit/Doppel-Buchung/Ruhezeit, Einteilen erst nach Bestätigung.
 */
/**
 * KI-Abschnitt 2.0 (Stefan, 14.12.2026, 01:59 Uhr): breiter, mit echten
 * Bildern aus der App statt Textkarten. Drei Schritte, je ein Telefon mit
 * der echten Ansicht (Satz im Kalender, Iris zeigt vorher, was sie tut,
 * fertiger Wochenplan beim Team). Handy: Karussell zum Wischen mit
 * Punkten; Desktop: drei Spalten, die beim Sichtbarwerden aufsteigen.
 */
const SHOTS = ["/media/mockups/ki-sagen.webp?v=11", "/media/mockups/ki-pruefen.webp?v=11", "/media/mockups/ki-fertig.webp?v=11"];
/** Welcher Teil der Aufnahme im Rahmen steht: Eingabe unten, Rückfrage unten, Plan oben. */
const FOCUS = ["50% 100%", "50% 92%", "50% 0%"];

export default function SiteKi({ more = true }: { more?: boolean }) {
  const { t } = useT();
  const track = useRef<HTMLOListElement>(null);
  const sec = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = sec.current;
    if (!el || !("IntersectionObserver" in window)) {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setShown(true), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const on = () => {
      const w = (el.firstElementChild as HTMLElement | null)?.offsetWidth || el.clientWidth;
      setActive(Math.max(0, Math.min(2, Math.round(el.scrollLeft / (w + 14)))));
    };
    el.addEventListener("scroll", on, { passive: true });
    return () => el.removeEventListener("scroll", on);
  }, []);

  const go = (i: number) => {
    const el = track.current;
    const card = el?.children[i] as HTMLElement | undefined;
    if (el && card) el.scrollTo({ left: card.offsetLeft - el.offsetLeft, behavior: "smooth" });
  };

  return (
    <section ref={sec} className={`kx site-keep ${shown ? "is-shown" : ""}`} aria-labelledby="ki-h">
      <div className="kx-in">
        <div className="kx-head">
          <span className="kx-iris" aria-hidden>
            <Iris state={shown ? "generating" : "idle"} tone="farben" size={44} />
          </span>
          <h2 id="ki-h" className="kx-h">
            Stundello <span className="serif-i">KI.</span>{" "}
            <span className="kx-soft">{t("site.ki.lead")}</span>
          </h2>
        </div>

        <ol ref={track} className="kx-track">
          {[1, 2, 3].map((n, i) => (
            <li key={n} className="kx-card" style={{ transitionDelay: `${i * 120}ms` }}>
              <div className="kx-phone">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={SHOTS[i]} alt={t(`site.ki.s${n}.h`)} loading="lazy" width={600} height={1298} style={{ objectPosition: FOCUS[i] }} />
              </div>
              <div className="kx-copy">
                <span className="kx-step">
                  <b>{n}</b>
                  {t(`site.ki.step${n}`)}
                </span>
                <h3 className="kx-ch">{t(`site.ki.s${n}.h`)}</h3>
                <p className="kx-cp">{t(`site.ki.s${n}.p`)}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="kx-dots" role="tablist" aria-label={t("site.ki.title")}>
          {[0, 1, 2].map((i) => (
            <button key={i} type="button" role="tab" aria-selected={active === i} aria-label={t(`site.ki.step${i + 1}`)} onClick={() => go(i)} className={active === i ? "is-on" : ""} />
          ))}
        </div>

        {more && (
          <Link prefetch={false} href="/ki" className="site-arrow-link kx-more">
            {t("site.ki.more")}<Spitze />
          </Link>
        )}
      </div>
    </section>
  );
}
