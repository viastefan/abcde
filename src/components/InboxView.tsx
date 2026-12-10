"use client";

import { useCallback, useEffect, useState } from "react";
import type { AppNotification } from "@/lib/types";

/**
 * Inbox (Bündel 3): das Benachrichtigungs-Center als eigene Ansicht —
 * dieselbe Datenquelle wie die Glocke, aber als ruhige Liste mit
 * Ungelesen-Zustand und „Alle als gelesen markieren".
 */

const KIND_DOT: Record<string, string> = {
  "chat.message": "#2563eb",
  "material.request": "#a97b2f",
  "material.status": "#a97b2f",
  "form.submitted": "#7763b4",
  "absence.request": "#b84a72",
  "absence.decision": "#b84a72",
  inspection: "#0f766e",
  "geo.flag": "#dc2626",
};

function whenLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  return sameDay
    ? `Heute, ${time} Uhr`
    : `${d.toLocaleDateString("de-DE", { day: "numeric", month: "short" })}, ${time} Uhr`;
}

export default function InboxView() {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/notifications", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setItems((await res.json()).notifications || []);
    setLoaded(true);
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 30_000);
    return () => clearInterval(t);
  }, [load]);

  async function markAllRead() {
    setBusy(true);
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "readAll" }),
    }).catch(() => undefined);
    await load();
    setBusy(false);
  }

  async function markRead(id: string) {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "read", id }),
    }).catch(() => undefined);
    void load();
  }

  const unread = items.filter((n) => !n.readAt).length;

  return (
    <section>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-headline font-bold tracking-tight">Inbox</h2>
        {unread > 0 && (
          <button
            onClick={markAllRead}
            disabled={busy}
            className="shrink-0 text-sm font-semibold text-soft transition hover:text-ink disabled:opacity-50"
          >
            Alle als gelesen markieren
          </button>
        )}
      </div>
      {unread > 0 && (
        <p className="mt-1 text-sm text-soft">
          {unread} {unread === 1 ? "ungelesene Nachricht" : "ungelesene Nachrichten"}
        </p>
      )}

      {!loaded ? (
        <p className="mt-8 text-sm text-faint">Einen Moment …</p>
      ) : items.length === 0 ? (
        <p className="mt-8 text-[15px] text-faint">
          Noch nichts in deiner Inbox. Neue Einsätze, Entscheidungen und Nachrichten landen hier.
        </p>
      ) : (
        <ul className="mt-6 flex flex-col">
          {items.map((n) => (
            <li key={n.id} className="border-b border-divider">
              <button
                onClick={() => !n.readAt && void markRead(n.id)}
                className="flex w-full items-start gap-3.5 py-4 text-left transition hover:opacity-75"
              >
                <span
                  className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: KIND_DOT[n.kind] || "#a3a3a3" }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className={`block text-[15px] leading-snug tracking-tight ${n.readAt ? "font-medium text-soft" : "font-bold"}`}>
                    {n.title}
                  </span>
                  <span className="mt-0.5 block text-sm leading-snug text-soft">{n.body}</span>
                  <span className="mt-1 block text-[12px] text-faint">{whenLabel(n.createdAt)}</span>
                </span>
                {!n.readAt && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-accent" aria-label="Ungelesen" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
