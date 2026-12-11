"use client";

/**
 * Gemeinsame Zustände der ganzen App (Bündel 5 · UI-Ausbau):
 * Leerzustand, Lade-Gerüst und Fehler-Hinweis in einer Sprache —
 * Punkt als Leitmotiv der Marke, ein Satz, eine Aktion.
 * Bewusst NICHT das Logo-Zeichen: das Punkte-Motiv steht allein,
 * die Logo-Entscheidung (alt/neu) bleibt davon unberührt.
 */

/** Drei Punkte als ruhiges Marken-Motiv auf weicher Kachel. */
function DotMotif() {
  return (
    <span
      aria-hidden
      className="flex h-14 w-14 items-center justify-center gap-[5px] rounded-sheet bg-primary-faint"
    >
      <span className="h-2 w-2 rounded-full bg-secondary" />
      <span className="h-2.5 w-2.5 rounded-full bg-primary" />
      <span className="h-2 w-2 rounded-full bg-ink/25" />
    </span>
  );
}

export function EmptyState({
  title,
  actionLabel,
  onAction,
}: {
  /** Ein freundlicher Satz, was hier stehen wird. */
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <DotMotif />
      <p className="mt-4 max-w-xs text-[15px] font-medium leading-[1.5] text-soft">{title}</p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="press mt-5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary/85"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

/** Lade-Gerüst: eine Karte in Karten-Form (für Listen-Anfänge). */
export function SkeletonCard() {
  return (
    <div aria-hidden className="rounded-card p-5 ring-1 ring-line">
      <div className="skeleton h-5 w-2/5 rounded-full" />
      <div className="skeleton mt-4 h-9 w-3/5 rounded-field" />
      <div className="skeleton mt-3 h-4 w-4/5 rounded-full" />
    </div>
  );
}

/** Lade-Gerüst: n Zeilen (Listen, Verläufe, Threads). */
export function SkeletonRows({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-hidden className="flex flex-col gap-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="skeleton h-11 w-11 shrink-0 rounded-field" />
          <div className="min-w-0 flex-1">
            <div className="skeleton h-4 w-1/2 rounded-full" />
            <div className="skeleton mt-2 h-3.5 w-3/4 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Einheitlicher Fehler-Hinweis (statt verstreuter danger-Absätze). */
export function ErrorNote({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-panel bg-danger/10 px-4 py-3 text-[13px] font-medium leading-[1.5] text-danger">
      {children}
    </p>
  );
}
