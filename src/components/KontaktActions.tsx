"use client";

/**
 * Kontakt-Tasten (Website, 13.12.2026): öffnen den Website-Chat
 * („schifta:open-chat", optional direkt im Anliegen) oder die Mail.
 */
export const KONTAKT_MAIL = "stefandirnberger@viawen.com";

export function openSiteChat(topic?: string) {
  window.dispatchEvent(new CustomEvent("schifta:open-chat", { detail: topic ? { topic } : {} }));
}

export function KontaktHeroButtons() {
  return (
    <div className="mt-9 flex flex-wrap items-center gap-2.5">
      <button
        type="button"
        onClick={() => openSiteChat()}
        className="site-btn inline-flex h-12 items-center rounded-full px-7 text-[16px] font-bold transition"
      >
        Im Chat schreiben
      </button>
      <a
        href={`mailto:${KONTAKT_MAIL}`}
        className="inline-flex h-12 items-center rounded-full bg-fill px-6 text-[16px] font-bold transition hover:opacity-80"
      >
        E-Mail schreiben
      </a>
    </div>
  );
}

const ANLIEGEN = [
  { topic: "erstgespraech", title: "Erstgespräch buchen", text: "Zwanzig Minuten, wir zeigen Schifta an deinem Alltag." },
  { topic: "wechsel-check", title: "Wechsel-Check", text: "Schick deinen heutigen Plan, wir zeigen ihn dir in Schifta." },
  { topic: "app-testen", title: "App testen", text: "Der schnellste Weg in die Demo, ohne Konto." },
  { topic: "frage", title: "Frage zur App", text: "Funktion, Einrichtung, Tarif. Du bekommst eine Antwort von uns." },
  { topic: "team-firma", title: "Team und Firma", text: "Viele Objekte, ein Sonderfall? Wir sagen ehrlich, ob es passt." },
];

export function KontaktAnliegen() {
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
            <span className="text-[20px] font-bold tracking-tight">{a.title}</span>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-soft transition group-hover:translate-x-0.5 group-hover:text-ink">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </span>
          <span className="mt-2 text-[16px] leading-[1.5] text-soft">{a.text}</span>
        </button>
      ))}
      <a
        href={`mailto:${KONTAKT_MAIL}`}
        className="group flex flex-col items-start rounded-[28px] bg-ink p-7 text-left text-paper transition duration-300 hover:-translate-y-0.5 active:scale-[.98]"
      >
        <span className="text-[20px] font-bold tracking-tight">Lieber per Mail?</span>
        <span className="mt-2 break-all text-[16px] leading-[1.5] opacity-75">{KONTAKT_MAIL}</span>
      </a>
    </div>
  );
}
