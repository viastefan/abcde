"use client";

import { useEffect, useState } from "react";
import { getSiteTheme, setSiteTheme, THEME_EVENT, type SiteTheme } from "@/lib/theme";
import { useT } from "@/lib/i18n/client";

/**
 * Hell / Dunkel / Company für die Website (Stefan, 13.12.2026, 18:47 Uhr; Company 17.12.2026):
 * ruhige Wörter wie die Sprachwahl. Hell ist der Standard; die Wahl gilt
 * nur für die Website und bleibt im Browser gemerkt.
 */
const THEMES: { id: SiteTheme; key: string }[] = [
  { id: "hell", key: "settings.themeLight" },
  { id: "dunkel", key: "settings.themeDark" },
  { id: "company", key: "site.theme.company" },
];

export default function SiteThemeSwitch({ className = "" }: { className?: string }) {
  const { t } = useT();
  const [theme, setTheme] = useState<SiteTheme>("hell");
  useEffect(() => {
    const sync = () => setTheme(getSiteTheme());
    sync();
    window.addEventListener(THEME_EVENT, sync);
    return () => window.removeEventListener(THEME_EVENT, sync);
  }, []);
  return (
    <div role="group" aria-label={THEMES.map((x) => t(x.key)).join(" / ")} className={`flex flex-wrap items-center gap-x-5 gap-y-1 text-[15px] ${className}`}>
      {THEMES.map((x) => (
        <button
          key={x.id}
          type="button"
          aria-pressed={theme === x.id}
          onClick={() => setSiteTheme(x.id)}
          className={`font-semibold transition ${theme === x.id ? "text-ink" : "text-soft hover:text-ink"}`}
        >
          {t(x.key)}
        </button>
      ))}
    </div>
  );
}
