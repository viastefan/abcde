"use client";

import { useT } from "@/lib/i18n/client";

/**
 * Kontakt-Tasten (Website, 13.12.2026): öffnen den Website-Chat
 * („schifta:open-chat", optional direkt im Anliegen) oder die Mail.
 */
/** WhatsApp-Nummer (nur Ziffern, mit Landesvorwahl) für wa.me. */
export const WHATSAPP_NUMMER = "491637044875";
export const KONTAKT_MAIL = "stefandirnberger@viawen.com";

export function openSiteChat(topic?: string) {
  window.dispatchEvent(new CustomEvent("schifta:open-chat", { detail: topic ? { topic } : {} }));
}

export function KontaktHeroButtons() {
  const { t } = useT();
  return (
    <div className="mt-9 flex flex-wrap items-center gap-2.5">
      <button
        type="button"
        onClick={() => openSiteChat()}
        className="site-btn inline-flex h-12 items-center rounded-full px-7 text-[16px] font-bold transition"
      >
        {t("site.kontakt.chatBtn")}
      </button>
      <a
        href={`mailto:${KONTAKT_MAIL}`}
        className="inline-flex h-12 items-center rounded-full bg-fill px-6 text-[16px] font-bold transition hover:opacity-80"
      >
        {t("site.kontakt.mailBtn")}
      </a>
    </div>
  );
}

const ANLIEGEN = ["erstgespraech", "wechsel-check", "app-testen", "frage", "team-firma"].map((topic) => ({
  topic,
  title: `site.kontakt.a.${topic}.title`,
  text: `site.kontakt.a.${topic}.text`,
}));

export function KontaktAnliegen() {
  const { t } = useT();
  return (
    <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {ANLIEGEN.map((a) => (
        <button
          key={a.topic}
          type="button"
          onClick={() => openSiteChat(a.topic)}
          className="group flex flex-col items-start rounded-[28px] bg-fill p-7 text-left transition duration-300 hover:-translate-y-0.5 active:scale-[.98]"
        >
          <span className="flex w-full items-center justify-between gap-3">
            <span className="text-[20px] font-bold tracking-tight">{t(a.title)}</span>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-soft transition group-hover:translate-x-0.5 group-hover:text-ink">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </span>
          <span className="mt-2 text-[16px] leading-[1.5] text-soft">{t(a.text)}</span>
        </button>
      ))}
      <a
        href={`mailto:${KONTAKT_MAIL}`}
        className="group flex flex-col items-start rounded-[28px] bg-ink p-7 text-left text-paper transition duration-300 hover:-translate-y-0.5 active:scale-[.98]"
      >
        <span className="text-[20px] font-bold tracking-tight">{t("site.kontakt.mailCard")}</span>
        <span className="mt-2 break-all text-[16px] leading-[1.5] opacity-75">{KONTAKT_MAIL}</span>
      </a>
    </div>
  );
}
