"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { everyActive } from "@/lib/active";
import { createPortal } from "react-dom";
import type { AppNotification, NotificationKind } from "@/lib/types";
import EmptyState from "./EmptyState";

import { WordLoader } from "./Logo";
function timeLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return today
    ? d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " Uhr"
    : d.toLocaleDateString("de-DE", { day: "numeric", month: "short" }) +
        ", " +
        d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) +
        " Uhr";
}

const KIND_COLOR: Partial<Record<NotificationKind, string>> = {
  "chat.report": "#121314",
  "chat.message": "#121314",
  "material.request": "#606162",
  "material.status": "#606162",
  "incident.new": "#121314",
  "incident.status": "#606162",
  "cover.assigned": "#121314",
  "form.submitted": "#121314",
  assignment: "#121314",
  "task.done": "#4b9bf0",
  "task.review": "#4b9bf0",
  "wage.paid": "#4b9bf0",
  "wage.change": "#121314",
  "time.decision": "#606162",
  inspection: "#4e4337",
  "absence.request": "#606162",
  "absence.decision": "#606162",
  "swap.request": "#121314",
  "swap.decision": "#121314",
  report: "#121314",
  invite: "#121314",
  "geo.flag": "#606162",
  "correction.request": "#606162",
  "correction.decision": "#606162",
  "room.done": "#737066",
  "service.due": "#4b9bf0",
  "device.due": "#606162",
};

/**
 * Hinweise-Center: Glocke mit Zähler + ruhiges Panel — komplett im
 * Viewport verankert (Mobil: feste Karte unter dem Kopfbereich mit
 * Rand; Desktop: an der Glocke). Nur Einträge (Icon-Punkt + Kurztext
 * + Zeit), Leerzustand „Nichts Neues." — keine technischen Status-
 * Texte (die stehen in der Admin-Systemansicht).
 */
export default function NotificationsBell({
  placement = "down",
}: {
  /** "up": Panel schwebt über der Glocke (Desktop-Seitenleiste unten);
   *  "down" (Standard): darunter — Kopfzeilen. Mobil immer fest unter
   *  dem Kopfbereich. Bedienmuster: schwebende Karte am Auslöser
   *  (ChatGPT/Claude), nie ein Seitenwechsel. */
  placement?: "down" | "up";
} = {}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<React.CSSProperties>({});

  const load = useCallback(async () => {
    const res = await fetch("/api/notifications", { cache: "no-store" }).catch(() => null);
    if (!res || !res.ok) return;
    const data = await res.json().catch(() => null);
    if (!data) return;
    setItems(Array.isArray(data.notifications) ? data.notifications : []);
    setUnread(typeof data.unread === "number" ? data.unread : 0);
    setLoaded(true);
  }, []);

  useEffect(() => {
    void load();
    const t = everyActive(() => void load(), 60_000);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      const tg = e.target as Node;
      if (rootRef.current && !rootRef.current.contains(tg) && !panelRef.current?.contains(tg)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open ]);

  async function markRead(id: string) {
    const res = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "read", id }),
    }).catch(() => null);
    if (res?.ok) {
      const data = await res.json().catch(() => null);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: n.readAt || new Date().toISOString() } : n)));
      if (typeof data?.unread === "number") setUnread(data.unread);
    }
  }

  async function markAllRead() {
    const res = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "readAll" }),
    }).catch(() => null);
    if (res?.ok) {
      setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() })));
      setUnread(0);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={(e) => {
          // Über allem (Stefan, 13.12.2026): Das Pop-up hängt am Seiten-
          // ende (Portal), steht vor Seitenleiste und Inhalt; dahinter
          // dunkelt die Seite leicht ab.
          const r = e.currentTarget.getBoundingClientRect();
          if (window.innerWidth >= 640) {
            setPos(
              placement === "up"
                ? { left: Math.max(12, r.left), bottom: window.innerHeight - r.top + 10, top: "auto", maxHeight: r.top - 30 }
                : { right: Math.max(12, window.innerWidth - r.right), top: r.bottom + 10, maxHeight: window.innerHeight - r.bottom - 30 },
            );
          } else setPos({});
          setOpen((v) => !v);
          if (!open) void load();
        }}
        aria-label={unread > 0 ? `Benachrichtigungen, ${unread} ungelesen` : "Benachrichtigungen"}
        className="relative grid h-10 w-10 place-items-center rounded-full bg-white/60 shadow-sm backdrop-blur-md transition hover:bg-white/85"
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 8.5a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4s2-1.5 2-6.5" />
          <path d="M10 19a2 2 0 0 0 4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-[14px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && typeof document !== "undefined" && createPortal(
        <>
        <div className="pop-scrim fixed inset-0 z-[95] bg-[#050607]/25" aria-hidden onMouseDown={() => setOpen(false)} />
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Hinweise"
          style={pos}
          className="pop-in fixed inset-x-3 top-[76px] z-[96] h-auto overflow-y-auto rounded-sheet bg-white p-2 shadow-pop sm:inset-x-auto sm:w-[380px]"
        >
          <div className="flex items-center justify-between px-3 pb-1 pt-2">
            <p className="text-[15px] font-semibold tracking-tight">Hinweise</p>
            {unread > 0 && (
              <button type="button" onClick={markAllRead} className="text-[14px] font-medium text-link hover:underline">
                Alle gelesen
              </button>
            )}
          </div>
          {!loaded ? (
            <WordLoader size={26} />
          ) : items.length === 0 ? (
            <EmptyState icon="glocke" compact title="Alles ruhig." sub="Neue Hinweise erscheinen hier — du bist auf dem neuesten Stand." />
          ) : (
            <ul className="max-h-[55vh] overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!n.readAt) void markRead(n.id);
                      setOpen(false);
                      window.dispatchEvent(new CustomEvent("schifta:open-inbox"));
                    }}
                    className={`flex w-full items-start gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-fill ${n.readAt ? "opacity-70" : ""}`}
                  >
                    <span
                      className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: KIND_COLOR[n.kind] || "#606162" }}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold tracking-tight">{n.title}</span>
                      <span className="mt-0.5 line-clamp-2 block text-[14px] leading-snug text-soft">{n.body}</span>
                    </span>
                    <span className="shrink-0 text-[14px] font-medium text-faint">{timeLabel(n.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        </>,
        document.body,
      )}
    </div>
  );
}
