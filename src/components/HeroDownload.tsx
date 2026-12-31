"use client";

import Link from "next/link";
import { useInstall } from "@/lib/install";
import { APPSTORE_DA, APPSTORE_URL, PLAY_DA, PLAY_URL } from "@/lib/stores";
import { AppleMark, PlayMark } from "./StoreBadges";
import { useT } from "@/lib/i18n/client";

const Down = (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14" />
  </svg>
);

/**
 * Zweite Hero-Taste (13.12.2026): die App laden, mit Zeichen. Auf dem
 * iPhone das Apple-Zeichen und „Im App Store laden", auf Android das
 * Play-Zeichen, am Rechner die Seite mit der
 * Desktop-App. Bis das Gerät erkannt ist, steht die Rechner-Fassung da
 * (gleiche Breite, kein Springen).
 */
export default function HeroDownload({ className = "" }: { className?: string }) {
  const { ready, platform } = useInstall();
  const { t } = useT();
  const cls = `${className} gap-2`;

  if (!ready || platform === "desktop") {
    return (
      <Link prefetch={false} href="/download" className={cls}>
        {Down}
        {t("site.hero.app.desktop")}
      </Link>
    );
  }
  // Handy: direkt in den Store (iPhone: Apple-Zeichen, Android: Play-Zeichen). Bis die App dort steht: „Bald", mit dem Weg über den Browser.
  const ios = platform === "ios";
  return (
    <Link prefetch={false} href={ios ? APPSTORE_URL : PLAY_URL} className={cls}>
      {ios ? <AppleMark size={18} /> : <PlayMark size={16} />}
      {t(ios ? (APPSTORE_DA ? "site.hero.app.ios.store" : "site.stores.bald.apple") : PLAY_DA ? "site.hero.app.android.store" : "site.stores.bald.play")}
    </Link>
  );
}
