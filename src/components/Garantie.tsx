/**
 * Garantie-Bausteine (Stefan, 15:16 Uhr): dezentes Siegel als
 * Hintergrund im Garantie-Abschnitt, Marker-Hervorhebung für den
 * Kernsatz und die Garantie-Paragraphen im Wortlaut — nur, was die
 * Technik wirklich leistet (Hash-Kette, Korrektur-Historie, Prüf-ID).
 * Keine Zertifizierungs-Behauptung, keine DATEV-Aussage.
 */
export function GarantieSiegel({ tone = "light", className = "" }: { tone?: "light" | "dark"; className?: string }) {
  const color = tone === "light" ? "#FFFFFF" : "#14161A";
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
    <span className="rounded-[3px] bg-amber-300 px-1.5 py-0.5 font-bold !text-[#15130f] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]">
      {children}
    </span>
  );
}

export const GARANTIE_PARAGRAPHEN = [
  {
    nr: "§ 1",
    title: "Gegenstand",
    text: "Jeder Eintrag deines Arbeitsprotokolls — Schichtstart, Pause, Rundgang, Feierabend — erhält bei seiner Erstellung eine Prüfsumme (Hash). Jede Prüfsumme leitet sich aus dem vorherigen Eintrag ab. So entsteht eine lückenlose Kette, die dein Protokoll fälschungssicher macht.",
  },
  {
    nr: "§ 2",
    title: "Was als Änderung gilt",
    text: "Als Änderung gilt jede nachträgliche Korrektur von Zeiten, Pausen oder Angaben. Änderungen löschen nichts: Sie werden als neue Einträge mit Grund und Zeitpunkt angehängt und durchlaufen die Freigabe deiner Firma. Original und Änderung bleiben beide dauerhaft sichtbar.",
  },
  {
    nr: "§ 3",
    title: "Nachweis & Prüf-ID",
    text: "Jeder Bericht und jeder Export trägt Prüfvermerk und Prüf-ID. Die Kette lässt sich jederzeit in der App prüfen — das Ergebnis lautet „Kette geprüft — lückenlos“ oder zeigt exakt die Stelle, an der sie unterbrochen ist.",
  },
  {
    nr: "§ 4",
    title: "Grenzen — ehrlich gesagt",
    text: "Die Kette beweist die Unversehrtheit deiner Einträge ab dem Moment ihrer Erstellung in Stundello. Sie ist ein technischer Nachweis, keine behördliche Zertifizierung, und ersetzt keine steuerliche Prüfung. Zeiten und Standorte beruhen auf den Angaben des jeweiligen Geräts im Moment der Erfassung.",
  },
];

export function GarantieParagraphen() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {GARANTIE_PARAGRAPHEN.map((p) => (
        <article key={p.nr} className="rounded-card p-7 ring-1 ring-line">
          <p className="text-[13px] font-bold tracking-[0.02em] text-primary">
            {p.nr} · {p.title}
          </p>
          <p className="mt-2.5 text-[15px] font-medium leading-[1.6] text-soft">{p.text}</p>
        </article>
      ))}
    </div>
  );
}
