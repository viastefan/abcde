"use client";

/**
 * Neue App-Spitze (Stefan, 11.12.2026, 19:35 Uhr): Der Header ist
 * KOMPLETT raus. Stattdessen:
 *  1. Der AVATAR oben links ersetzt das Menü-Icon — Tippen öffnet
 *     die Seitenleiste. Am Avatar hängt der Zähler der neuen
 *     Nachrichten („4 neue Nachrichten").
 *  2. NEUE Benachrichtigungen erscheinen direkt darunter als
 *     hochwertiger Glas-Container — jede einzeln wegklickbar (×),
 *     Tippen auf die Karte führt in die Inbox.
 * Desktop behält seine feste Seitenleiste; die Karten erscheinen
 * auch dort oben im Inhalt, der Avatar-Knopf nur mobil.
 */
import { useCallback, useEffect, useState } from "react";
import type { AppNotification } from "@/lib/types";
import Avatar from "./Avatar";

const KIND_DOT: Record<string, string> = {
  "chat.message": "#2545d3",
  "material.request": "#7763b4",
  "material.status": "#7763b4",
  "cover.assigned": "#2545d3",
  assignment: "#2545d3",
  "absence.request": "#7763b4",
  "absence.decision": "#7763b4",
  "swap.request": "#2545d3",
  "swap.decision": "#2545d3",
  "time.decision": "#7763b4",
  "correction.request": "#7763b4",
  "correction.decision": "#7763b4",
  inspection: "#0f766e",
  report: "#2545d3",
  invite: "#5b8c4e",
  "geo.flag": "#b84a72",
  "shift.reminder": "#2545d3",
  "game.reward": "#7763b4",
};

export default function AppTopBar({
  userName,
  userEmail,
  userAvatarUrl,
  onOpenSidebar,
  onOpenInbox,
}: {
  userName: string;
  userEmail: string;
  userAvatarUrl?: string;
  onOpenSidebar: () => void;
  onOpenInbox: () => void;
}) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);

  const load = useCallback(async () => {
    const res = await fetch("/api/notifications", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = await res.json().catch(() => null);
    if (!data) return;
    setItems(Array.isArray(data.notifications) ? data.notifications : []);
    setUnread(typeof data.unread === "number" ? data.unread : 0);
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

  async function dismiss(id: string) {
    setItems((prev) => prev.filter((n) => n.id !== id));
    setUnread((u) => Math.max(0, u - 1));
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "dismiss", id }),
    }).catch(() => undefined);
    void load();
  }

  const fresh = items.filter((n) => !n.readAt).slice(0, 2);

  return (
    <div className="pt-[max(1rem,env(safe-area-inset-top))]">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label={unread > 0 ? `Menü öffnen — ${unread} neue Nachrichten` : "Menü öffnen"}
          className="relative shrink-0 rounded-full transition active:scale-95 lg:hidden"
        >
          <Avatar name={userName} email={userEmail} avatarUrl={userAvatarUrl} size={44} />
          {unread > 0 && (
            <span className="absolute -right-1.5 -top-1.5 grid h-[22px] min-w-[22px] place-items-center rounded-full bg-primary px-1 text-[11.5px] font-bold text-white ring-2 ring-paper">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
        {unread > 0 && (
          <p className="text-[13.5px] font-semibold text-soft lg:hidden">
            {unread} neue {unread === 1 ? "Nachricht" : "Nachrichten"}
          </p>
        )}
      </div>

      {fresh.length > 0 && (
        <div className="mt-3 flex flex-col gap-2">
          {fresh.map((n) => (
            <div
              key={n.id}
              className="animate-rise flex items-start gap-3 rounded-[20px] bg-white/75 p-3.5 pr-2.5 shadow-pop backdrop-blur-xl"
            >
              <span
                className="mt-[7px] h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: KIND_DOT[n.kind] || "#2545d3" }}
                aria-hidden
              />
              <button type="button" onClick={onOpenInbox} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-[14.5px] font-bold leading-snug tracking-tight">{n.title}</span>
                {n.body && <span className="mt-0.5 line-clamp-2 block text-[13.5px] leading-snug text-soft">{n.body}</span>}
              </button>
              <button
                type="button"
                onClick={() => void dismiss(n.id)}
                aria-label="Benachrichtigung wegklicken"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-faint transition hover:bg-fill hover:text-ink active:scale-95"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
          ))}
          {unread > fresh.length && (
            <button
              type="button"
              onClick={onOpenInbox}
              className="self-start rounded-full bg-fill px-3.5 py-1.5 text-[12.5px] font-semibold text-soft transition hover:text-ink"
            >
              + {unread - fresh.length} weitere in der Inbox
            </button>
          )}
        </div>
      )}
    </div>
  );
}
