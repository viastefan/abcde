"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AppNotification, NotificationKind } from "@/lib/types";

const KIND_LABEL: Record<NotificationKind, string> = {
  "chat.message": "Nachricht",
  "material.request": "Material",
  "material.status": "Material",
  "form.submitted": "Formular",
  assignment: "Einsatz",
  "time.decision": "Zeiten",
  inspection: "Kontrolle",
  "absence.request": "Abwesenheit",
  "absence.decision": "Abwesenheit",
  "swap.request": "Tausch",
  "swap.decision": "Tausch",
  report: "Bericht",
  invite: "Einladung",
  "geo.flag": "Standort",
};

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

/**
 * Benachrichtigungs-Center: Glocke mit Zähler + Liste mit Gelesen-Status.
 * Der Kanal ist ehrlich die App selbst — eine Mail geht nur zusätzlich
 * raus, wenn serverseitig ein Schlüssel hinterlegt ist (Statuszeile).
 */
export default function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [mailConfigured, setMailConfigured] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/notifications", { cache: "no-store" }).catch(() => null);
    if (!res || !res.ok) return;
    const data = await res.json().catch(() => null);
    if (!data) return;
    setItems(Array.isArray(data.notifications) ? data.notifications : []);
    setUnread(typeof data.unread === "number" ? data.unread : 0);
    setMailConfigured(Boolean(data.mailConfigured));
    setLoaded(true);
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 60_000);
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
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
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
        onClick={() => {
          setOpen((v) => !v);
          if (!open) void load();
        }}
        aria-label={unread > 0 ? `Benachrichtigungen, ${unread} ungelesen` : "Benachrichtigungen"}
        className="relative grid h-10 w-10 place-items-center rounded-full ring-1 ring-line transition hover:bg-fill"
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 8.5a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4s2-1.5 2-6.5" />
          <path d="M10 19a2 2 0 0 0 4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-[min(92vw,380px)] rounded-sheet bg-white p-2 shadow-2xl ring-1 ring-line">
          <div className="flex items-center justify-between px-3 pb-1 pt-2">
            <p className="text-[15px] font-semibold tracking-tight">Benachrichtigungen</p>
            {unread > 0 && (
              <button type="button" onClick={markAllRead} className="text-[13px] font-medium text-accent hover:underline">
                Alle gelesen
              </button>
            )}
          </div>
          {!loaded ? (
            <p className="px-3 py-4 text-sm text-faint">Einen Moment …</p>
          ) : items.length === 0 ? (
            <p className="px-3 py-4 text-sm text-soft">
              Noch nichts Neues. Neue Einsätze, Entscheidungen und Berichte landen hier.
            </p>
          ) : (
            <ul className="max-h-[55vh] overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => !n.readAt && void markRead(n.id)}
                    className={`block w-full rounded-2xl px-3 py-2.5 text-left transition hover:bg-fill ${n.readAt ? "opacity-70" : ""}`}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="flex items-center gap-2 text-[14px] font-semibold tracking-tight">
                        {!n.readAt && <span className="h-2 w-2 shrink-0 rounded-full bg-accent" aria-hidden />}
                        {n.title}
                      </span>
                      <span className="shrink-0 text-[11px] font-medium text-faint">{KIND_LABEL[n.kind]}</span>
                    </span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-soft">{n.body}</span>
                    <span className="mt-1 block text-[11px] text-faint">{timeLabel(n.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="border-t border-divider px-3 pb-2 pt-2.5 text-[11px] leading-snug text-faint">
            {mailConfigured
              ? "Benachrichtigungen kommen hier in der App an — wichtige zusätzlich per E-Mail."
              : "Benachrichtigungen kommen nur hier in der App an. E-Mail-Versand ist serverseitig noch nicht eingerichtet, Push ist nicht aktiv."}
          </p>
        </div>
      )}
    </div>
  );
}
