"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Bildabschnitt „Handy bei der Arbeit?" (Stefan, 16.12.2026): dunkles
 * Einsatzfoto, darüber setzt sich der Spruch Wort für Wort schnell in
 * Liquid-Glass-Plättchen zusammen. Foto: eigenes Stundello-Foto.
 */
export default function HandyBand() {
  const { t } = useT();
  const ref = useRef<HTMLElement>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setOn(true), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const zeilen = [t("site.handy.a"), t("site.handy.b")].map((z) => z.split(" "));
  let i = 0;

  return (
    <section ref={ref} className={`hb ${on ? "is-in" : ""}`} aria-label={`${t("site.handy.a")} ${t("site.handy.b")}`}>
      <div className="hb-bild" style={{ backgroundImage: "url(/photos/handy-arbeit.jpg)" }} aria-hidden />
      <div className="hb-schatten" aria-hidden />
      <h2 className="hb-h" aria-hidden>
        {zeilen.map((ws, z) => (
          <span key={z} className="hb-zeile">
            {ws.map((w) => {
              const d = i++;
              return (
                <span key={d} className="hb-wort" style={{ ["--d" as string]: `${d * 85}ms` }}>
                  <span className="hb-glas" />
                  <span className="hb-txt">{w}</span>
                </span>
              );
            })}
          </span>
        ))}
      </h2>
    </section>
  );
}
