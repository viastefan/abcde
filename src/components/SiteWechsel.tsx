"use client";

import { useT } from "@/lib/i18n/client";

/**
 * Wechsel (Website-Umbau 13.12.2026). Ehrlich: eine automatische
 * Datenübernahme gibt es noch nicht. Angeboten wird der Wechsel-Check —
 * die Anfrage landet als echter Lead (/api/leads, Thema „wechsel-check"),
 * mit Bestätigungsmail, wenn eine E-Mail angegeben wird.
 */
export default function SiteWechsel() {
  const { t } = useT();
  return (
    <section id="wechsel" className="scroll-mt-28 py-20 sm:py-32">
      <div className="max-w-3xl">
        <h2>{t("site.wechsel.h2")}</h2>
        <p className="mt-5 max-w-2xl text-soft">
          {t("site.wechsel.text")}
        </p>
        <button
          type="button"
          onClick={() =>
            window.dispatchEvent(new CustomEvent("schifta:open-chat", { detail: { topic: "wechsel-check" } }))
          }
          className="site-btn mt-8 inline-flex h-12 items-center rounded-full px-6 text-[16px] font-bold transition"
        >
          {t("site.wechsel.btn")}
        </button>
      </div>
    </section>
  );
}
