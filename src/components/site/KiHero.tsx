"use client";
import { serifLast } from "@/lib/splitLead";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useT } from "@/lib/i18n/client";
import Iris from "../Iris";

/**
 * Hero der Unterseite „Stundello KI": große Iris in der Mitte, darum
 * schweben Sätze, wie man sie Iris schreibt. Die Fläche wechselt
 * langsam zwischen Petrol und Mint; mit der Maus kippt die Bühne
 * leicht (3D). Ohne Bewegung (reduced motion) steht alles still.
 */
export default function KiHero() {
  const { t } = useT();
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = stage.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const on = (e: PointerEvent) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const x = e.clientX / window.innerWidth - 0.5;
        const y = e.clientY / window.innerHeight - 0.5;
        el.style.setProperty("--rx", `${(-y * 8).toFixed(2)}deg`);
        el.style.setProperty("--ry", `${(x * 10).toFixed(2)}deg`);
      });
    };
    window.addEventListener("pointermove", on, { passive: true });
    return () => {
      window.removeEventListener("pointermove", on);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  const chips = [t("site.ki.c.say"), t("site.ki.ab5.q1"), t("site.ki.ab5.q2"), t("site.ki.c.chk3")];
  return (
    <section className="kih site-keep">
      <div className="kih-bg" aria-hidden />
      <div ref={stage} className="kih-stage" aria-hidden>
        <div className="kih-orb">
          <Iris state="thinking" tone="farben" size={220} />
        </div>
        {chips.map((c, i) => (
          <span key={i} className={`kih-chip kih-chip-${i}`}>
            {c}
          </span>
        ))}
      </div>
      <div className="kih-text">
        <h1>{serifLast(t("site.ki.h1"))}</h1>
        <p>{t("site.ki.lead")}</p>
        <Link prefetch={false} href="/register?von=ki" className="kih-cta">
          {t("site.ki.cta")}
        </Link>
      </div>
    </section>
  );
}
