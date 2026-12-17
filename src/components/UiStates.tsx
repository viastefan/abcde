"use client";

import DotShape from "./DotShape";
import DotsIcon from "./DotsIcon";
import Iris, { type IrisState } from "./Iris";
import { WordLoader } from "./Logo";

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
const EMPTY_STATES: IrisState[] = ["thinking", "generating", "analyzing"];
function DotMotif({ compact = false, seed = "" }: { compact?: boolean; seed?: string }) {
  // Klein, aber lebendig (Stefan, 13.12.2026); die Bewegung wechselt je Ort.
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return <Iris state={EMPTY_STATES[h % EMPTY_STATES.length]} tone="grau" size={compact ? 38 : 50} />;
}

export function EmptyState({
  title,
  sub,
  compact = false,
  actionLabel,
  onAction,
  icon,
}: {
  /** 3D-Zeichen aus Avens Punkten statt der Kugel („chat", „schluessel" …). */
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
      {icon === "chat" || icon === "schluessel" ? <DotShape shape={icon} size={compact ? 76 : 124} /> : icon ? <DotsIcon src={`/icons3d/${icon}.png`} size={compact ? 64 : 104} grid={compact ? 30 : 42} mono /> : <DotMotif compact={compact} seed={title} />}
      <p className={`font-bold tracking-tight ${compact ? "mt-2 text-[15px]" : "mt-3 text-[17px]"}`}>
        {title}
      </p>
      {sub && (
        <p className={`mt-1 max-w-[280px] leading-snug text-soft ${compact ? "text-[14px]" : "text-[14px]"}`}>
          {sub}
        </p>
      )}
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
