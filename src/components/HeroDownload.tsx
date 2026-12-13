"use client";

import { useState } from "react";
import Link from "next/link";
import { useInstall } from "@/lib/install";
import InstallGuide from "./InstallGuide";
import { useT } from "@/lib/i18n/client";

const Apple = (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M16.37 12.63c.02 2.6 2.28 3.47 2.3 3.48-.02.06-.36 1.24-1.19 2.45-.72 1.05-1.46 2.1-2.63 2.12-1.15.02-1.52-.68-2.84-.68-1.31 0-1.73.66-2.82.7-1.13.04-1.99-1.14-2.71-2.18-1.48-2.14-2.61-6.04-1.09-8.67.75-1.31 2.1-2.14 3.56-2.16 1.11-.02 2.16.75 2.84.75.68 0 1.95-.93 3.29-.79.56.02 2.13.23 3.14 1.7-.08.05-1.87 1.1-1.85 3.28ZM14.2 6.24c.6-.73 1-1.74.89-2.74-.86.03-1.9.57-2.52 1.3-.55.64-1.04 1.67-.91 2.65.96.07 1.94-.49 2.54-1.21Z" />
  </svg>
);
const Down = (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14" />
  </svg>
);

/**
 * Zweite Hero-Taste (13.12.2026): die App laden, mit Zeichen. Auf dem
 * iPhone das Apple-Zeichen und die Anleitung zum Home-Bildschirm, auf
 * Android der Installations-Dialog, am Rechner die Seite mit der
 * Desktop-App. Bis das Gerät erkannt ist, steht die Rechner-Fassung da
 * (gleiche Breite, kein Springen).
 */
export default function HeroDownload({ className = "" }: { className?: string }) {
  const { ready, platform, canPrompt, promptInstall } = useInstall();
  const [guide, setGuide] = useState(false);
  const { t } = useT();
  const cls = `${className} gap-2`;

  if (!ready || platform === "desktop") {
    return (
      <Link href="/download" className={cls}>
        {Down}
        {t("site.hero.app.desktop")}
      </Link>
    );
  }
  const ios = platform === "ios";
  return (
    <>
      <button
        type="button"
        className={cls}
        onClick={() => {
          if (canPrompt) void promptInstall();
          else setGuide(true);
        }}
      >
        {ios ? Apple : Down}
        {t(ios ? "site.hero.app.ios" : "site.hero.app.android")}
      </button>
      <InstallGuide open={guide} onClose={() => setGuide(false)} platform={ios ? "ios" : "android"} />
    </>
  );
}
