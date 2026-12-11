"use client";

import { useCallback, useEffect, useState } from "react";
import type { AppNotification } from "@/lib/types";
import { EmptyState, SkeletonRows } from "./UiStates";

/**
 * Inbox (Stefan, 11.12.2026, 19:35 Uhr): Alles landet hier —
 * Freigaben, Plan-Änderungen, Entscheidungen, Team-Nachrichten.
 * MODULAR: Die Blöcke (Freigaben · Schichten · Team · System)
 * lassen sich per Pfeil-Knöpfen in der Reihenfolge verstellen;
 * die Anordnung bleibt auf dem Gerät gespeichert. Jede Nachricht
 * lässt sich direkt wegklicken (× = endgültig entfernt, wie oben
 * an der App-Spitze). Tippen markiert als gelesen.
 */

const KIND_DOT: Record<string, string> = {
  "chat.message": "#2545d3",
  "material.request": "#a97b2f",
  "material.status": "#a97b2f",
  "form.submitted": "#7763b4",
  "absence.request": "#b84a72",
  "absence.decision": "#b84a72",
  "correction.request": "#2545d3",
  "correction.decision": "#2545d3",
  "device.due": "#7763b4",
  "time.decision": "#2545d3",
  inspection: "#0f766e",
  "geo.flag": "#dc2626",
};

type ModuleId = "freigaben" | "schichten" | "team" | "system";

const MODULES: { id: ModuleId; title: string; kinds: string[] }[] = [
  {
    id: "freigaben",
    title: "Freigaben & Anträge",
    kinds: [
      "absence.request",
      "absence.decision",
      "correction.request",
      "correction.decision",
      "swap.request",
      "swap.decision",
      "material.request",
      "material.status",
      "time.decision",
      "form.submitted",
    ],
  },
  {
    id: "schichten",
    title: "Schichten & Einsätze",
    kinds: ["assignment", "cover.assigned", "shift.reminder", "geo.flag", "inspection"],
  },
  { id: "team", title: "Team & Chat", kinds: ["chat.message", "invite"] },
  { id: "system", title: "Berichte & System", kinds: ["report", "device.due", "game.reward"] },
];

const ORDER_KEY = "schifta-inbox-order-v1";
const DEFAULT_ORDER: ModuleId[] = ["freigaben", "schichten", "team", "system"];

function moduleOf(kind: string): ModuleId {
  return MODULES.find((m) => m.kinds.includes(kind))?.id || "system";
}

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
  const [order, setOrder] = useState<ModuleId[]>(DEFAULT_ORDER);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(ORDER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ModuleId[];
        const valid = parsed.filter((id) => DEFAULT_ORDER.includes(id));
        const missing = DEFAULT_ORDER.filter((id) => !valid.includes(id));
        if (valid.length) setOrder([...valid, ...missing]);
      }
    } catch {
      /* Standard-Reihenfolge bleibt. */
    }
  }, []);

  function move(id: ModuleId, dir: -1 | 1) {
    setOrder((prev) => {
      const idx = prev.indexOf(id);
      const swap = idx + dir;
      if (idx < 0 || swap < 0 || swap >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[swap]] = [next[swap], next[idx]];
      try {
        window.localStorage.setItem(ORDER_KEY, JSON.stringify(next));
      } catch {
        /* Nur Anzeige. */
      }
      return next;
    });
  }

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

  async function dismiss(id: string) {
    setItems((prev) => prev.filter((n) => n.id !== id));
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "dismiss", id }),
    }).catch(() => undefined);
    void load();
  }

  const unread = items.filter((n) => !n.readAt).length;
  const grouped = order
    .map((id) => ({
      module: MODULES.find((m) => m.id === id)!,
      entries: items.filter((n) => moduleOf(n.kind) === id),
    }))
    .filter((g) => g.entries.length > 0);

  return (
    <section className="mx-auto w-full max-w-[680px]">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-headline font-bold tracking-tight">Inbox</h2>
        {unread > 0 && (
          <button
            onClick={markAllRead}
            disabled={busy}
            className="shrink-0 text-sm font-semibold text-soft transition hover:text-ink disabled:opacity-50"
          >
            Alle gelesen
          </button>
        )}
      </div>
      {unread > 0 && (
        <p className="mt-1 text-sm text-soft">
          {unread} {unread === 1 ? "neue Nachricht" : "neue Nachrichten"}
        </p>
      )}

      {!loaded ? (
        <div className="mt-8">
          <SkeletonRows rows={4} />
        </div>
      ) : items.length === 0 ? (
        <EmptyState title="Alles ruhig." sub="Freigaben, Einsätze und Team-Nachrichten landen hier." />
      ) : (
        <div className="mt-6 flex flex-col gap-7">
          {grouped.map(({ module, entries }, gi) => {
            const moduleUnread = entries.filter((n) => !n.readAt).length;
            return (
              <div key={module.id}>
                <div className="flex items-center gap-2">
                  <h3 className="text-[15px] font-bold tracking-tight">{module.title}</h3>
                  {moduleUnread > 0 && (
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold text-white">
                      {moduleUnread}
                    </span>
                  )}
                  <span className="ml-auto flex gap-1">
                    <button
                      type="button"
                      onClick={() => move(module.id, -1)}
                      disabled={gi === 0}
                      aria-label={`${module.title} nach oben`}
                      className="grid h-8 w-8 place-items-center rounded-full bg-white/60 text-soft shadow-sm backdrop-blur-md transition hover:text-ink disabled:opacity-35"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M12 19V5M5 12l7-7 7 7" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={() => move(module.id, 1)}
                      disabled={gi === grouped.length - 1}
                      aria-label={`${module.title} nach unten`}
                      className="grid h-8 w-8 place-items-center rounded-full bg-white/60 text-soft shadow-sm backdrop-blur-md transition hover:text-ink disabled:opacity-35"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M12 5v14M5 12l7 7 7-7" />
                      </svg>
                    </button>
                  </span>
                </div>
                <ul className="mt-2 flex flex-col">
                  {entries.map((n) => (
                    <li key={n.id} className="flex items-start gap-2">
                      <button
                        onClick={() => !n.readAt && void markRead(n.id)}
                        className="flex min-w-0 flex-1 items-start gap-3.5 py-3.5 text-left transition hover:opacity-75"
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
                      <button
                        type="button"
                        onClick={() => void dismiss(n.id)}
                        aria-label="Nachricht wegklicken"
                        className="mt-3 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/60 text-faint shadow-sm backdrop-blur-md transition hover:text-ink active:scale-95"
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
                          <path d="M6 6l12 12M18 6L6 18" />
                        </svg>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
