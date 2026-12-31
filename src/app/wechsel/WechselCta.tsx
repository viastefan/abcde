"use client";

import Spitze from "@/components/site/Spitze";
import Link from "next/link";
import { useT } from "@/lib/i18n/client";

/**
 * Haupttaste der Wechsel-Seite: öffnet den Website-Chat direkt im
 * Anliegen „Wechsel-Check“ (echter Lead über /api/leads), daneben der
 * Weg zur Kontaktseite.
 */
export default function WechselCta({ className = "" }: { className?: string }) {
  const { t } = useT();
  return (
    <div className={`wx-cta flex flex-wrap items-center gap-x-6 gap-y-3 ${className}`}>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent("schifta:open-chat", { detail: { topic: "wechsel-check" } }))}
        className="site-btn inline-flex h-12 items-center justify-center rounded-full bg-ink px-6 text-[16px] font-bold text-paper transition active:scale-95"
      >
        {t("site.wx.cta")}
      </button>
      <Link prefetch={false} href="/kontakt" className="inline-flex items-center text-[16px] font-bold text-ink transition hover:opacity-70">
        {t("site.wx.ctaKontakt")}<Spitze />
      </Link>
    </div>
  );
}
