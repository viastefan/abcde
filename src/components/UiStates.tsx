"use client";

import Iris from "./Iris";

/**
 * Gemeinsame Zustände der ganzen App (Bündel 5 · UI-Ausbau):
 * Leerzustand, Lade-Gerüst und Fehler-Hinweis in einer Sprache —
 * IRIS als Leitmotiv, ein Satz, eine Aktion.
 */

/**
 * Leerzustände sind nicht mehr tot (Stefan, 11.12.2026): IRIS, die
 * Netz-Kugel der App-KI, schwebt ruhig über dem Hinweis — dieselbe
 * Figur wie überall in der App (Iris.tsx, 1:1-Port aus Festag).
 * Reduced Motion = Standbild (in der Komponente selbst geregelt).
 */
function DotMotif({ compact = false }: { compact?: boolean }) {
  return <Iris state="idle" tone="grau" size={compact ? 64 : 96} />;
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
