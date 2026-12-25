"use client";

import LiveReveal from "./LiveReveal";
import LiveChecklist from "./LiveChecklist";
import { useT } from "@/lib/i18n/client";

/**
 * Startseite (Stefan, 25.12.2026): das Foto mit der Aufgabenliste zum Anklicken, wie auf der Seite
 * Gebäudereinigung. Gleiche Bausteine, gleiche Texte (site.gr.live2.*).
 */
export default function SiteLive() {
  const { t } = useT();
  return (
    <section className="lv lv-start mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10" aria-label={t("site.gr.live2.h")}>
      <LiveReveal side="right">
        <div className="lv-stage">
          <figure className="lv-photo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/photos/glas-reinigung-1.jpg" alt={t("site.gr.photo2")} loading="lazy" />
          </figure>
          <div className="lv-ui"><LiveChecklist /></div>
        </div>
        <div className="lv-copy">
          <h2>{t("site.gr.live2.h")}</h2>
          <p className="mt-3 text-soft">{t("site.gr.live2.p")}</p>
        </div>
      </LiveReveal>
    </section>
  );
}
