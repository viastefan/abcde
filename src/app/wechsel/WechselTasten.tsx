"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n/client";
import s from "@/components/neu/seite.module.css";

/** Haupttaste der Wechsel-Seite: führt auf die Kontaktseite mit dem Anliegen „Wechsel-Check“ schon gewählt, daneben der einfache Weg dorthin. */
export default function WechselTasten() {
  const { t } = useT();
  return (
    <>
      <Link prefetch={false} href="/kontakt?thema=wechsel-check" className={s.start}>{t("site.wx.cta")}</Link>
      <Link prefetch={false} href="/kontakt" className={s.zweite}>{t("site.wx.ctaKontakt")}</Link>
    </>
  );
}
