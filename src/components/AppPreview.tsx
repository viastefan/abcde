import Logo from "./Logo";

/**
 * App-Vorschau für die Website: eine gebaute Mini-Ansicht des echten
 * Start-Screens (gleiche Tokens, gleiche Bausteine wie HomeView +
 * TasksView + AiComposer) — Begrüßung, Heute-Zeit, laufende Session,
 * Aufgabe mit Bereichen und das KI-Eingabefeld unten. Rein statisch,
 * keine Daten, keine Logik.
 */
export default function AppPreview() {
  return (
    <div className="overflow-hidden rounded-card bg-paper text-left shadow-card ring-1 ring-line">
      {/* Kopf wie in der App */}
      <div className="flex items-center justify-between gap-3 border-b border-divider px-5 py-4 sm:px-7">
        <span className="flex items-center gap-2.5">
          <Logo size={26} animated={false} />
          <span className="text-[17px] font-bold tracking-tight">Schifta</span>
        </span>
        <span className="truncate rounded-full bg-fill px-3 py-1 text-[11px] font-semibold text-soft">
          Mitarbeiterin · Reinigung Berger
        </span>
      </div>

      <div className="grid gap-x-12 px-5 py-6 sm:px-7 lg:grid-cols-2 lg:py-8">
        {/* Linke Spalte: Tag + Sessions */}
        <div>
          <p className="text-[24px] font-bold leading-tight tracking-tight">Guten Morgen, Anna!</p>
          <p className="mt-6 text-[12px] font-semibold uppercase tracking-widest text-faint">Heute</p>
          <p className="mt-1 text-[44px] font-bold leading-none tabular-nums tracking-tight">3 h 24 min</p>

          <div className="mt-6 flex flex-col">
            <div className="flex items-center justify-between gap-3 border-b border-divider py-3.5">
              <div className="min-w-0">
                <p className="flex items-center gap-2 truncate text-[14px] font-medium text-soft">
                  <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-accent" />
                  Praxis Dr. Sommer
                </p>
                <p className="mt-0.5 text-[19px] font-bold tabular-nums tracking-tight">1 h 12 min</p>
                <p className="text-[12px] text-faint">läuft · seit 08:02 Uhr · Standort erfasst</p>
              </div>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-inkfix text-white">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <circle cx="12" cy="13" r="7.5" />
                  <path d="M12 9.5V13l2.5 2M9.5 3.5h5" />
                </svg>
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 py-3.5">
              <div className="min-w-0">
                <p className="truncate text-[14px] font-medium text-soft">Büro am Stadtpark</p>
                <p className="mt-0.5 text-[19px] font-bold tabular-nums tracking-tight">2 h 12 min</p>
                <p className="text-[12px] text-faint">06:00–08:12 Uhr · inkl. 15 min Pause</p>
              </div>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-fill text-soft">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 12.5l5 5L20 6.5" />
                </svg>
              </span>
            </div>
          </div>
        </div>

        {/* Rechte Spalte: Aufgabe mit Bereichen */}
        <div className="mt-8 lg:mt-0">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[17px] font-bold tracking-tight">Aufgabe: Praxis putzen</p>
            <p className="shrink-0 text-[12px] font-semibold text-soft">2 von 4 Bereichen</p>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-fill">
            <div className="h-full w-1/2 rounded-full bg-inkfix" />
          </div>
          <div className="mt-4 flex flex-col gap-2.5">
            {[
              { label: "Wartezimmer", done: true },
              { label: "Behandlungsraum", done: true },
              { label: "Bad", done: false },
              { label: "Küche", done: false },
            ].map((a) => (
              <div
                key={a.label}
                className="flex items-center justify-between gap-3 rounded-2xl px-4 py-3 ring-1 ring-line"
              >
                <span className={`text-[14px] font-medium ${a.done ? "text-soft line-through decoration-line" : ""}`}>
                  {a.label}
                </span>
                {a.done ? (
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-inkfix text-white">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 12.5l5 5L20 6.5" />
                    </svg>
                  </span>
                ) : (
                  <span className="h-7 w-7 shrink-0 rounded-full ring-2 ring-line" />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* KI-Eingabefeld wie in der App */}
      <div className="px-5 pb-5 sm:px-7 sm:pb-6">
        <div className="flex items-center gap-2 rounded-composer bg-paper p-1.5 shadow-composer ring-1 ring-line">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-fill text-soft">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </span>
          <p className="min-w-0 flex-1 truncate py-2 text-[14px] text-faint">
            Anna arbeitet morgen von 8 bis 16 Uhr …
          </p>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-white">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 19V5M5 12l7-7 7 7" />
            </svg>
          </span>
        </div>
      </div>
    </div>
  );
}
