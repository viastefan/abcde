/**
 * Garantie-Bausteine (Stefan, 15:16 Uhr): dezentes Siegel als
 * Hintergrund im Garantie-Abschnitt, Marker-Hervorhebung für den
 * Kernsatz und die Garantie-Paragraphen im Wortlaut — nur, was die
 * Technik wirklich leistet (Hash-Kette, Korrektur-Historie, Prüf-ID).
 * Keine Zertifizierungs-Behauptung, keine DATEV-Aussage.
 */
export function GarantieSiegel({ tone = "light", className = "" }: { tone?: "light" | "dark"; className?: string }) {
  const color = tone === "light" ? "#FFFFFF" : "#111213";
  return (
    <svg
      viewBox="0 0 200 200"
      aria-hidden
      className={className}
      fill="none"
      stroke={color}
      style={{ opacity: tone === "light" ? 0.1 : 0.06 }}
    >
      <defs>
        <path id="siegel-kreis" d="M100,100 m-74,0 a74,74 0 1,1 148,0 a74,74 0 1,1 -148,0" />
      </defs>
      <circle cx="100" cy="100" r="96" strokeWidth="1.5" />
      <circle cx="100" cy="100" r="88" strokeWidth="0.75" />
      <circle cx="100" cy="100" r="56" strokeWidth="1" />
      <text fontSize="12.5" fontWeight="700" letterSpacing="2.5" fill={color} stroke="none">
        <textPath href="#siegel-kreis">STUNDELLO · FÄLSCHUNGSSICHER PROTOKOLLIERT · GARANTIE ·</textPath>
      </text>
      <path d="M82 101.5l12 12 24-26" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Textmarker auf dem Kernsatz — wie von Hand angestrichen. */
export function Marker({ children }: { children: React.ReactNode }) {
  return (
    <span className="st-marker rounded-[3px] px-1.5 py-0.5 font-bold [box-decoration-break:clone] [-webkit-box-decoration-break:clone]">
      {children}
    </span>
  );
}

/** Die Garantie im Wortlaut, je Sprache. Nur, was die App wirklich tut (geprüft am 31.12.2026: api/shifts, lib/protocol, lib/pdf-proof). */
export const GARANTIE_PARAGRAPHEN: Record<string, { nr: string; title: string; text: string }[]> = {
  de: [
    { nr: "§ 1", title: "Gegenstand", text: "Jeder Eintrag deines Arbeitsprotokolls, etwa Schichtstart, Schichtende, Rundgang oder Freigabe, erhält eine Prüfsumme (Hash). Sie leitet sich aus dem vorherigen Eintrag ab. So entsteht eine Kette, die dein Protokoll fälschungssicher macht." },
    { nr: "§ 2", title: "Was als Änderung gilt", text: "Eine freigegebene Zeit wird nie überschrieben. Eine Korrektur ist ein neuer Eintrag mit Grund und Zeitpunkt, das Original bleibt lesbar." },
    { nr: "§ 3", title: "Nachweis & Prüfnummer", text: "Berichte und Stundenzettel als PDF tragen eine Prüfnummer, Lohn- und Steuer-Exporte einen Prüfvermerk mit Prüf-ID. Ob die Kette stimmt, zeigt die App: „Lückenlos geprüft“ oder „Hier stimmt etwas nicht“." },
    { nr: "§ 4", title: "Grenzen, ehrlich gesagt", text: "Die Kette beweist die Unversehrtheit deiner Einträge ab dem Moment ihrer Erstellung in Stundello. Sie ist ein technischer Nachweis, keine behördliche Zertifizierung, und ersetzt keine steuerliche Prüfung. Die Uhrzeit kommt vom Server, nur ohne Netz vom Gerät. Der Standort kommt immer vom Gerät." },
  ],
  en: [
    { nr: "§ 1", title: "What it covers", text: "Every entry in your work log, such as shift start, shift end, round or approval, gets a checksum (hash). It is derived from the entry before it. This creates a chain that makes your log tamper-proof." },
    { nr: "§ 2", title: "What counts as a change", text: "An approved time is never overwritten. A correction is a new entry with a reason and a time, and the original stays readable." },
    { nr: "§ 3", title: "Proof & check number", text: "Reports and timesheets as PDF carry a check number, payroll and tax exports a verification note with a check ID. The app shows whether the chain is intact: “Checked, no gaps” or “Something is wrong here”." },
    { nr: "§ 4", title: "Limits, honestly", text: "The chain proves that your entries are intact from the moment they are created in Stundello. It is technical proof, not an official certification, and does not replace a tax audit. The time comes from the server, and from the device only when there is no connection. The location always comes from the device." },
  ],
  pl: [
    { nr: "§ 1", title: "Przedmiot", text: "Każdy wpis w twoim protokole pracy, na przykład start zmiany, koniec zmiany, obchód lub zatwierdzenie, dostaje sumę kontrolną (hash). Wynika ona z poprzedniego wpisu. Tak powstaje łańcuch, który chroni protokół przed fałszerstwem." },
    { nr: "§ 2", title: "Co jest zmianą", text: "Zatwierdzony czas nigdy nie jest nadpisywany. Korekta to nowy wpis z powodem i godziną, a oryginał pozostaje czytelny." },
    { nr: "§ 3", title: "Dowód i numer kontrolny", text: "Raporty i karty czasu w PDF mają numer kontrolny, a eksporty płac i podatków adnotację z identyfikatorem kontrolnym. Czy łańcuch jest cały, pokazuje aplikacja: „Sprawdzone, bez luk” albo „Coś się tu nie zgadza”." },
    { nr: "§ 4", title: "Granice, mówiąc uczciwie", text: "Łańcuch dowodzi, że twoje wpisy są nienaruszone od chwili utworzenia w Stundello. To dowód techniczny, a nie urzędowy certyfikat, i nie zastępuje kontroli podatkowej. Godzina pochodzi z serwera, a z urządzenia tylko bez sieci. Lokalizacja zawsze pochodzi z urządzenia." },
  ],
  ru: [
    { nr: "§ 1", title: "Предмет", text: "Каждая запись твоего рабочего журнала, например начало смены, конец смены, обход или подтверждение, получает контрольную сумму (хеш). Она выводится из предыдущей записи. Так возникает цепочка, которая защищает журнал от подделки." },
    { nr: "§ 2", title: "Что считается изменением", text: "Подтверждённое время никогда не перезаписывается. Исправление — это новая запись с причиной и временем, а оригинал остаётся доступным." },
    { nr: "§ 3", title: "Подтверждение и проверочный номер", text: "Отчёты и табели в PDF имеют проверочный номер, а выгрузки по зарплате и налогам отметку о проверке с ID. Цела ли цепочка, показывает приложение: «Проверено, без пробелов» или «Здесь что-то не так»." },
    { nr: "§ 4", title: "Границы, честно", text: "Цепочка доказывает, что твои записи не изменены с момента создания в Stundello. Это техническое подтверждение, а не государственный сертификат, и оно не заменяет налоговую проверку. Время берётся с сервера, а с устройства только без сети. Геолокация всегда приходит с устройства." },
  ],
};

export function GarantieParagraphen() {
  return (
    <div className="gp">
      {GARANTIE_PARAGRAPHEN.de.map((p) => (
        <article key={p.nr} className="sbn-karte gp-karte">
          <span className="gp-nr">{p.nr}</span>
          <h3>{p.title}</h3>
          <p>{p.text}</p>
        </article>
      ))}
    </div>
  );
}
