"use client";

import { useEffect, useState } from "react";
import { isSiteDark, setSiteDark, THEME_EVENT } from "@/lib/theme";
import { useT } from "@/lib/i18n/client";

/**
 * Hell / Dunkel für die Website (Stefan, 13.12.2026, 18:47 Uhr): zwei
 * ruhige Wörter wie die Sprachwahl. Hell ist der Standard; die Wahl gilt
 * nur für die Website und bleibt im Browser gemerkt.
 */
export default function SiteThemeSwitch({ className = "" }: { className?: string }) {
  const { t } = useT();
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const sync = () => setDark(isSiteDark());
    sync();
    window.addEventListener(THEME_EVENT, sync);
    return () => window.removeEventListener(THEME_EVENT, sync);
  }, []);
  return (
    <div role="group" aria-label={`${t("settings.themeLight")} / ${t("settings.themeDark")}`} className={`flex items-center gap-x-5 text-[15px] ${className}`}>
      {[false, true].map((d) => (
        <button
          key={String(d)}
          type="button"
          aria-pressed={dark === d}
          onClick={() => setSiteDark(d)}
          className={`font-semibold transition ${dark === d ? "text-ink" : "text-soft hover:text-ink"}`}
        >
          {t(d ? "settings.themeDark" : "settings.themeLight")}
        </button>
      ))}
    </div>
  );
}
