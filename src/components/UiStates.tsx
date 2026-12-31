"use client";

import { WordLoader } from "./Logo";
import NelloHint from "./NelloHint";

/**
 * Gemeinsame Zustände der ganzen App (Bündel 5 · UI-Ausbau):
 * Leerzustand, Lade-Gerüst und Fehler-Hinweis in einer Sprache —
 * ein Zeichen, ein Satz, eine Aktion. Die Iris gehört nur Nello.
 */

export function EmptyState({
  title,
  sub,
  compact = false,
  actionLabel,
  onAction,
  icon = "aufgaben",
  say,
}: {
  /** Beispielsätze für Nello, darunter als schmale Kapsel. */
  say?: string[];
  /** Zeichen des Satzes („chat", „schluessel" …). */
  icon?: string;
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
      {/* Schlichtes Zeichen statt Punkt-Figur (Stefan, 25.12.2026: „diese Dinger überall wegmachen"). */}
      <span className="plain-sign" style={{ width: compact ? 44 : 56, height: compact ? 44 : 56 }}><img src={`/icons3d/${icon}.png`} alt="" className="plain-sign-hell" /><img src={`/icons3d/dunkel/${icon}.png`} alt="" className="plain-sign-dunkel" /></span>
      <p className={`font-bold tracking-tight ${compact ? "mt-2 text-[15px]" : "mt-3 text-[17px]"}`}>
        {title}
      </p>
      {sub && (
        <p className={`mt-1 max-w-[280px] leading-snug text-soft ${compact ? "text-[14px]" : "text-[14px]"}`}>
          {sub}
        </p>
      )}
      {say && <NelloHint say={say} />}
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="press mt-5 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper hover:opacity-90"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

/** Lade-Gerüst: eine Karte in Karten-Form (für Listen-Anfänge). */
export function SkeletonCard() {
  return <WordLoader className="rounded-card py-10 ring-1 ring-line" />;
}

/** Lade-Gerüst: n Zeilen (Listen, Verläufe, Threads). */
export function SkeletonRows({ rows = 3 }: { rows?: number }) {
  void rows;
  return <WordLoader />;
}

/** Einheitlicher Fehler-Hinweis (statt verstreuter danger-Absätze). */
export function ErrorNote({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-panel bg-danger/10 px-4 py-3 text-[14px] font-medium leading-[1.5] text-danger">
      {children}
    </p>
  );
}
