"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n/client";
import s from "@/components/neu/seite.module.css";

/** Haupttaste der Wechsel-Seite: öffnet die Anfrage mit dem Anliegen „Wechsel-Check“ (echter Eintrag über /api/leads), daneben der Weg zur Kontaktseite. */
export default function WechselTasten() {
  const { t } = useT();
  return (
    <>
      <button type="button" className={s.start} onClick={() => window.dispatchEvent(new CustomEvent("stundello:anfrage", { detail: { modus: "kontakt", thema: "wechsel-check" } }))}>{t("site.wx.cta")}</button>
      <Link prefetch={false} href="/kontakt" className={s.zweite}>{t("site.wx.ctaKontakt")}</Link>
    </>
  );
}
