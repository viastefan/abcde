import { serifLast } from "@/lib/splitLead";
import { getServerT } from "@/lib/i18n/server";

/**
 * „Sicher mit Stundello" (Stefan, 13.12.2026, 23:22 Uhr, Vorlage: Claude-
 * Seite „Wie du sicher browst"): vier Karten mit kleiner Oberfläche als
 * Bild, darunter Überschrift und zwei Zeilen. Nur, was gebaut ist:
 * Bestätigung vor jeder Änderung durch die KI (lib/ai/plan.ts),
 * Prüfsummen-Kette im Protokoll (lib/protocol.ts), Rechte je Rolle,
 * Wunsch-/Fehler-Meldung direkt aus der App (WishButton).
 */
export default async function SiteSicher() {
  const { t } = await getServerT();
  return (
    <section className="sec-sec site-keep" aria-labelledby="sec-h">
      <div className="sec-in">
        <h2 id="sec-h" className="sec-h">{serifLast(t("site.sec.h"))}</h2>
        <p className="sec-lead">{t("site.sec.lead")}</p>
        <div className="sec-grid">
          <article>
            <div className="sec-art">
              <div className="sec-plan">
                <p className="sec-plan-h">{t("site.sec.m1.h")}</p>
                <p className="sec-plan-row"><span>1</span>{t("site.sec.m1.r1")}</p>
                <p className="sec-plan-row"><span>2</span>{t("site.sec.m1.r2")}</p>
                <p className="sec-plan-btn">{t("site.sec.m1.btn")}</p>
              </div>
            </div>
            <h3>{t("site.sec.c1.h")}</h3>
            <p>{t("site.sec.c1.p")}</p>
          </article>
          <article>
            <div className="sec-art">
              <div className="sec-chain">
                {["a3f9", "7c21", "e08b"].map((h, i) => (
                  <div key={h} className="sec-link" style={{ animationDelay: `${i * 0.6}s` }}>
                    <span className="sec-link-t">{t(`site.sec.m2.r${i + 1}`)}</span>
                    <code>{h}…</code>
                  </div>
                ))}
              </div>
            </div>
            <h3>{t("site.sec.c2.h")}</h3>
            <p>{t("site.sec.c2.p")}</p>
          </article>
          <article>
            <div className="sec-art">
              <div className="sec-roles">
                <p><b>{t("site.sec.m3.owner")}</b><span className="is-ok">{t("site.sec.m3.all")}</span></p>
                <p><b>{t("site.sec.m3.staff")}</b><span>{t("site.sec.m3.own")}</span></p>
              </div>
            </div>
            <h3>{t("site.sec.c3.h")}</h3>
            <p>{t("site.sec.c3.p")}</p>
          </article>
          <article>
            <div className="sec-art">
              <div className="sec-wish">
                <span className="sec-wish-btn" aria-hidden>
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.3 1.1 2.2h5c0-.9.5-1.7 1.1-2.2A6 6 0 0 0 12 3z" />
                  </svg>
                </span>
                <span className="sec-wish-q">{t("site.sec.m4.q")}</span>
              </div>
            </div>
            <h3>{t("site.sec.c4.h")}</h3>
            <p>{t("site.sec.c4.p")}</p>
          </article>
        </div>
      </div>
    </section>
  );
}
