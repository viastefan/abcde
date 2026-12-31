"use client";

import { useEffect, useState } from "react";
import Iris from "./Iris";
import { WordLoader } from "./Logo";
import WayWheel from "./WayWheel";

/** Ein Weg von einer leeren Stelle aus: was man hier tun kann und was der Klick öffnet. */
export interface EmptyWay { label: string; go: () => void; /** Nur zeigen, wenn die Person Nello fragen kann (AppShell setzt die Klasse). */ nello?: boolean }

/**
 * Leere Stellen in der ganzen App: nur Nello und Text, kein Zeichen, kein Kasten (Stefan, 31.12.2026, 22:55: „alle Icons raus … nur Orbit und Text
 * daneben, und bei Klick gelangt man in die Ansicht dafür"). Gibt es etwas zu tun, steht das groß da und darüber klein, was fehlt; mehrere Wege
 * drehen sich als Rad um Nello (WayWheel). Sonst Titel und ein kurzer Satz. Vorbild: NelloEmpty.swift.
 */
export function EmptyState({
  title,
  sub,
  compact = false,
  actionLabel,
  onAction,
  ways,
}: {
  /** Kurzer Satz: was fehlt oder dass alles gut ist. */
  title: string;
  /** Leiser zweiter Satz, nur wenn es hier nichts zu tun gibt. */
  sub?: string;
  compact?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  ways?: EmptyWay[];
}) {
  const [asks, setAsks] = useState(false);
  useEffect(() => { const id = window.setTimeout(() => setAsks(document.documentElement.classList.contains("kann-nello")), 0); return () => window.clearTimeout(id); }, []);
  const list = (ways ?? (actionLabel && onAction ? [{ label: actionLabel, go: onAction }] : [])).filter((w: EmptyWay) => !w.nello || asks);
  if (list.length > 1 && !compact) return <WayWheel title={title} ways={list} />;
  return (
    <div className={`ne ${compact ? "is-klein" : ""}`} role="status">
      <Iris size={compact ? 42 : 62} />
      <div>
        {list.length ? <small>{title}</small> : <><b>{title}</b>{sub && <p>{sub}</p>}</>}
        {list.map((w) => <button key={w.label} type="button" onClick={w.go}>{w.label}</button>)}
      </div>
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
