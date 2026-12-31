"use client";

import { useState } from "react";
import Link from "next/link";
import { useInstall, type InstallPlatform } from "@/lib/install";
import InstallGuide, { type GuidePlatform } from "./InstallGuide";
import { useT } from "@/lib/i18n/client";

/**
 * Der eine „App installieren"-Knopf für Website, Installations-Karte
 * und Login-Screen. Die Weiche (lib/install.ts):
 *  - installiert gestartet → kein Knopf
 *  - natives Ereignis → echter Installations-Dialog (Chromium)
 *  - iOS / Android ohne Ereignis → Anleitung im Sheet
 *  - macOS-Safari → Dock-Anleitung im Sheet
 *  - Desktop sonst → „Web-App öffnen" (auf dem Login: gar nichts —
 *    man ist schon in der Web-App)
 */

type Variant = "website" | "card" | "login" | "nav";

const STYLES: Record<Variant, string> = {
  website: "", // Aussehen kommt von der Seite (className)
  card: "rounded-full bg-primary px-7 py-3.5 text-[15px] font-semibold text-white transition hover:bg-primary/85",
  nav: "site-dl inline-flex h-9 items-center gap-1.5 px-1 text-[15px] font-bold leading-none text-ink transition active:scale-95",
  login:
    "w-full rounded-full bg-white/15 py-4 text-center text-base font-semibold text-white ring-1 ring-white/50 backdrop-blur transition hover:bg-white/25",
};

function guidePlatform(platform: InstallPlatform, macSafari: boolean): GuidePlatform {
  if (platform === "ios") return "ios";
  if (platform === "android") return "android";
  return "mac";
}

export default function InstallButton({
  variant = "website",
  className = "",
  nur,
}: {
  variant?: Variant;
  className?: string;
  /** Nur auf diesem Gerät zeigen, wenn es für Handy und Rechner eigene Karten gibt. */
  nur?: "handy" | "rechner";
}) {
  const { ready, standalone, platform, canPrompt, macSafari, promptInstall } = useInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { t } = useT();

  // Vor dem Mount und in der installierten App: kein Knopf.
  if (!ready || standalone) return null;
  if (nur && (platform === "desktop") !== (nur === "rechner")) return null;

  const cls = `${STYLES[variant]} ${className}`.trim();
  const needsGuide = !canPrompt && (platform !== "desktop" || macSafari);

  // Desktop ohne nativen Dialog und ohne Dock-Weg: die Web-App ist der
  // Weg — als Link statt als toter Installieren-Knopf.
  if (!canPrompt && !needsGuide) {
    if (variant === "login" || variant === "nav") return null;
    return (
      <Link prefetch={false} href="/app" className={cls}>
        {t("site.install.webapp")}
      </Link>
    );
  }

  async function onClick() {
    if (canPrompt) {
      setBusy(true);
      await promptInstall();
      setBusy(false);
      // Angenommen → `appinstalled`/Standalone blendet den Knopf aus.
      // Abgelehnt → Ereignis verbraucht, nächster Render wechselt auf
      // Anleitung bzw. Web-App.
      return;
    }
    setGuideOpen(true);
  }

  return (
    <>
      <button type="button" onClick={onClick} disabled={busy} className={cls}>
        {variant === "nav" && (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14" />
          </svg>
        )}
        {busy ? "…" : variant === "nav" ? t("site.install.download") : t("site.install.install")}
      </button>
      {needsGuide && (
        <InstallGuide
          open={guideOpen}
          onClose={() => setGuideOpen(false)}
          platform={guidePlatform(platform, macSafari)}
        />
      )}
    </>
  );
}
