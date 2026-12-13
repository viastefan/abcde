import type { ReactNode } from "react";
import { getServerT } from "@/lib/i18n/server";
import LiveReveal from "./LiveReveal";
import LiveShift from "./LiveShift";
import LiveChecklist from "./LiveChecklist";
import LiveNachtrag from "./LiveNachtrag";
import LiveAi from "./LiveAi";
import LiveWeek from "./LiveWeek";

/**
 * Live-Ausschnitte (Website, 13.12.2026): echte Fotos aus dem Alltag,
 * darauf je ein originaler App-Ausschnitt als lebendige, antippbare
 * Mini-Komponente (keine Screenshots). Foto und Ausschnitt wechseln
 * die Seite von Zeile zu Zeile. Bewegung: site-motion.css (.lv-*).
 */
const ROWS: { k: string; img: string; pos: string; ui: ReactNode }[] = [
  { k: "shift", img: "/photos/portrait-kraft-1.jpg", pos: "50% 30%", ui: <LiveShift /> },
  { k: "check", img: "/photos/sanitaer-detail-1.jpg", pos: "50% 50%", ui: <LiveChecklist /> },
  { k: "nt", img: "/photos/einsatz-anfahrt-1.jpg", pos: "50% 40%", ui: <LiveNachtrag /> },
  { k: "ai", img: "/photos/hotel-reinigung-2.jpg", pos: "50% 45%", ui: <LiveAi /> },
  { k: "week", img: "/photos/team-einsatz-2.jpg", pos: "50% 35%", ui: <LiveWeek /> },
];

export default async function LiveShowcase() {
  const { t } = await getServerT();
  return (
    <section id="live" className="lv scroll-mt-28 py-20 sm:py-32">
      <div className="max-w-3xl">
        <h2>{t("site.live.h2")}</h2>
        <p className="mt-5 max-w-2xl text-soft">{t("site.live.text")}</p>
      </div>
      <div className="lv-list">
        {ROWS.map((r, i) => (
          <LiveReveal key={r.k} side={i % 2 === 0 ? "left" : "right"}>
            <div className="lv-stage">
              <figure className="lv-photo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={r.img} alt={t(`site.live.${r.k}.alt`)} loading="lazy" style={{ objectPosition: r.pos }} />
              </figure>
              <div className="lv-ui">{r.ui}</div>
            </div>
            <div className="lv-copy">
              <h3>{t(`site.live.${r.k}.h`)}</h3>
              <p className="mt-3 text-soft">{t(`site.live.${r.k}.p`)}</p>
            </div>
          </LiveReveal>
        ))}
      </div>
    </section>
  );
}
