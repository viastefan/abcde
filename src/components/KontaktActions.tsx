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

const KW: Record<string, Record<"de" | "en" | "pl" | "ru", string>> = {
  anfrage: { de: "Anfrage starten", en: "Start a request", pl: "Wyślij zapytanie", ru: "Отправить запрос" },
  anfrageP: { de: "Drei kurze Schritte. Wir melden uns meist am selben Werktag.", en: "Three short steps. We usually reply the same working day.", pl: "Trzy krótkie kroki. Zwykle odpowiadamy tego samego dnia roboczego.", ru: "Три коротких шага. Обычно отвечаем в тот же рабочий день." },
  wa: { de: "WhatsApp", en: "WhatsApp", pl: "WhatsApp", ru: "WhatsApp" },
  waP: { de: "Schreib uns direkt, auch mit Foto oder Sprachnachricht.", en: "Message us directly, photos and voice notes welcome.", pl: "Napisz bezpośrednio, także ze zdjęciem lub wiadomością głosową.", ru: "Пишите напрямую, можно с фото или голосовым." },
  mail: { de: "E-Mail", en: "Email", pl: "E-mail", ru: "E-mail" },
  chat: { de: "Chat auf der Website", en: "Website chat", pl: "Czat na stronie", ru: "Чат на сайте" },
  chatP: { de: "Für schnelle Fragen, gleich hier im Browser.", en: "For quick questions, right here in the browser.", pl: "Na szybkie pytania, od razu w przeglądarce.", ru: "Для быстрых вопросов, прямо в браузере." },
  passt: { de: "Passt Stundello zu deinem Betrieb?", en: "Is Stundello right for your business?", pl: "Czy Stundello pasuje do Twojej firmy?", ru: "Подходит ли Stundello вашей фирме?" },
  passtP: { de: "Drei Fragen, dann weißt du, welcher Tarif passt.", en: "Three questions, then you know which plan fits.", pl: "Trzy pytania i wiesz, który plan pasuje.", ru: "Три вопроса, и вы знаете, какой тариф подходит." },
  passtGo: { de: "Jetzt herausfinden", en: "Find out now", pl: "Sprawdź teraz", ru: "Узнать сейчас" },
};

const Pfeil = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);

/** Kontaktwege (17.12.2026): Anfrage im Dialog, WhatsApp, E-Mail, Chat, dazu die Einstiegsfrage. */
export function KontaktWege() {
  const { lang } = useT();
  const L = (k: string) => KW[k][lang as "de"] ?? KW[k].de;
  const auf = (modus: "kontakt" | "passt") => window.dispatchEvent(new CustomEvent("stundello:anfrage", { detail: { modus } }));
  return (
    <div className="kw">
      <button type="button" className="kw-k kw-haupt" onClick={() => auf("kontakt")}>
        <span className="kw-t">{L("anfrage")}<Pfeil /></span><span className="kw-p">{L("anfrageP")}</span>
      </button>
      <a className="kw-k" href={`https://wa.me/${WHATSAPP_NUMMER}`} target="_blank" rel="noopener noreferrer">
        <span className="kw-t">{L("wa")}<Pfeil /></span><span className="kw-p">{L("waP")}</span>
      </a>
      <a className="kw-k" href={`mailto:${KONTAKT_MAIL}`}>
        <span className="kw-t">{L("mail")}<Pfeil /></span><span className="kw-p kw-mail">{KONTAKT_MAIL}</span>
      </a>
      <button type="button" className="kw-k" onClick={() => openSiteChat()}>
        <span className="kw-t">{L("chat")}<Pfeil /></span><span className="kw-p">{L("chatP")}</span>
      </button>
      <div className="kw-passt">
        <div><h3>{L("passt")}</h3><p>{L("passtP")}</p></div>
        <button type="button" className="kw-go" onClick={() => auf("passt")}>{L("passtGo")}</button>
      </div>
    </div>
  );
}
