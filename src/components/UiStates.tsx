"use client";

/**
 * Gemeinsame Zustände der ganzen App (Bündel 5 · UI-Ausbau):
 * Leerzustand, Lade-Gerüst und Fehler-Hinweis in einer Sprache —
 * Punkt als Leitmotiv der Marke, ein Satz, eine Aktion.
 * Bewusst NICHT das Logo-Zeichen: das Punkte-Motiv steht allein,
 * die Logo-Entscheidung (alt/neu) bleibt davon unberührt.
 */

/**
 * Animiertes Punkte-Netz (Stefan, 11.12.2026): Leerzustände sind
 * nicht mehr tot — ein ruhiges Netz aus Punkten in der Sprache der
 * KI-Figur pulsiert sanft und kreist ganz langsam (CSS, Reduced
 * Motion = still). Dasselbe Muster gilt app-weit.
 */
const NET_DOTS: { cx: number; cy: number; r: number; delay: number }[] = [
  { cx: 60, cy: 60, r: 7, delay: 0 },
  { cx: 34, cy: 44, r: 4.5, delay: 0.3 },
  { cx: 86, cy: 44, r: 4.5, delay: 0.6 },
  { cx: 28, cy: 74, r: 3.6, delay: 0.9 },
  { cx: 92, cy: 74, r: 3.6, delay: 1.2 },
  { cx: 48, cy: 26, r: 3.2, delay: 1.5 },
  { cx: 72, cy: 26, r: 3.2, delay: 1.8 },
  { cx: 48, cy: 94, r: 3.2, delay: 2.1 },
  { cx: 72, cy: 94, r: 3.2, delay: 2.4 },
  { cx: 60, cy: 40, r: 3, delay: 0.45 },
  { cx: 42, cy: 62, r: 2.6, delay: 1.05 },
  { cx: 78, cy: 62, r: 2.6, delay: 1.65 },
];

function DotMotif({ compact = false }: { compact?: boolean }) {
  const size = compact ? 84 : 120;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden className="empty-net text-primary">
      <g className="empty-net__spin">
        {NET_DOTS.map((d, i) => (
          <circle
            key={i}
            cx={d.cx}
            cy={d.cy}
            r={d.r}
            fill="currentColor"
            className="empty-net__dot"
            style={{ animationDelay: `${d.delay}s` }}
            opacity={i === 0 ? 0.9 : 0.55}
          />
        ))}
      </g>
    </svg>
  );
}

export function EmptyState({
  title,
  sub,
  compact = false,
  actionLabel,
  onAction,
}: {
  /** Kurzer, positiver Satz — was hier stehen wird / dass alles gut ist. */
  title: string;
  /** Optionaler zweiter, leiser Satz. */
  sub?: string;
  compact?: boolean;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div
      className={`flex flex-col items-center text-center ${compact ? "px-4 py-5" : "px-6 py-10"}`}
      role="status"
    >
      <DotMotif compact={compact} />
      <p className={`font-bold tracking-tight ${compact ? "mt-2 text-[15px]" : "mt-3 text-[17px]"}`}>
        {title}
      </p>
      {sub && (
        <p className={`mt-1 max-w-[280px] leading-snug text-soft ${compact ? "text-[13px]" : "text-[13.5px]"}`}>
          {sub}
        </p>
      )}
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
