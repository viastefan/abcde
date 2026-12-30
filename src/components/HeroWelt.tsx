"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import TeamKugel from "./TeamKugel";
import EinzugsButton from "./EinzugsButton";
import { useT } from "@/lib/i18n/client";

/**
 * Dunkle Bühne unter dem Hero (Stefan, 15.12.2026, 20:55 Uhr): beim Scrollen
 * wird der Hintergrund zu einem dunklen Verlauf, ein Kreis aus Fotos der
 * Menschen aus der Reinigung baut sich auf, rechts daneben steht der Satz mit
 * den echten Konnektoren (Claude, ChatGPT, Muse per MCP). Symbolbilder
 * (Pexels/Unsplash, siehe public/photos/README.md), keine Kunden.
 */
const ORTE = [
  "praxis-raum-1", "schule-raum-1", "objekt-bad", "gastro-kueche", "restaurant-reinigung-1", "restaurant-reinigung-2",
  "hotel-reinigung-2", "kueche-reinigung-1", "boden-reinigung-1", "boden-reinigung-2", "boden-saugen-1", "fenster-reinigung-1",
  "glas-reinigung-1", "glas-reinigung-2", "detail-haende-1", "reinigungswagen-1", "sanitaer-reinigung-1", "sanitaer-detail-1",
  "team-einsatz-1", "team-einsatz-2", "team-einsatz-fenster", "reinigung-einsatz", "hotel-reinigung-1", "material-1",
].map((n) => `/photos/${n}.jpg`);

export default function HeroWelt() {
  const { t } = useT();
  const ref = useRef<HTMLElement>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setOn(true), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Mouseover (Stefan, 16.12.2026): die Iris reagiert auf den Zeiger ueber dem ganzen Cluster,
  // obwohl sie hinter/vor den Fotos liegt (Zeiger-Ereignisse werden an sie weitergereicht).
  useEffect(() => {
    const host = ref.current?.querySelector<HTMLElement>(".welt-kugel");
    const target = ref.current?.querySelector<HTMLElement>(".welt-iris-core > span");
    if (!host || !target) return;
    const fwd = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      target.dispatchEvent(new PointerEvent("pointermove", { clientX: e.clientX, clientY: e.clientY, pointerType: "mouse" }));
    };
    const leave = () => target.dispatchEvent(new PointerEvent("pointerleave"));
    host.addEventListener("pointermove", fwd);
    host.addEventListener("pointerleave", leave);
    return () => { host.removeEventListener("pointermove", fwd); host.removeEventListener("pointerleave", leave); };
  }, []);

  return (
    <section ref={ref} className={`welt ${on ? "is-in" : ""}`} aria-label={t("site.menschen.h2a")}>
      <div className="welt-wrap">
        <h2 className="welt-h">
          {t("site.menschen.h2a")}
          <span className="welt-soft block">{t("site.menschen.h2b")}</span>
        </h2>
        <div className="welt-grid">
          <div className="welt-kugel">
            <TeamKugel bilder={ORTE} ziehen />
          </div>
          <div className="welt-text">
            <p className="welt-big">
              {t("site.welt.l1")}{" "}
              <span className="welt-logos">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/favicon-site.svg?v=101" alt="Stundello" className="welt-logo-schifta" width={28} height={28} />{" "}
              {[["/connectors/claude-glyph.png", "Claude", true], ["/connectors/chatgpt.svg", "ChatGPT", false], ["/connectors/meta.svg", "Muse", false], ["/connectors/gemini.svg", "Gemini", false]].map(([src, alt, cl]) => (
                <span key={alt as string} className={`welt-logo ${cl ? "is-claude" : alt === "ChatGPT" ? "is-gpt" : alt === "Gemini" ? "is-gemini" : "is-meta"}`} role="img" aria-label={alt as string} style={{ WebkitMaskImage: `url(${src})`, maskImage: `url(${src})` }} />
              ))}
              </span>{" "}
              {(() => {
                const sätze = t("site.welt.l2").split(/(?<=[.!?])\s+/);
                return (<>{sätze.slice(0, 2).join(" ")}{sätze.length > 2 && <span className="welt-grau"> {sätze.slice(2).join(" ")}</span>}</>);
              })()}
            </p>
            <div className="welt-acts">
              <Link prefetch={false} href="/konnektoren" className="welt-link">{t("site.welt.link")} <span aria-hidden>›</span></Link>
              <EinzugsButton />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
