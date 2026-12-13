"use client";

import { useCallback, useEffect, useState } from "react";
import type { AppNotification, NotificationBox } from "@/lib/types";
import { EmptyState, SkeletonRows } from "./UiStates";
import { useT } from "@/lib/i18n/client";

/**
 * Inbox (Stefan, 11.12.2026, 19:35 Uhr): Alles landet hier —
 * Freigaben, Plan-Änderungen, Entscheidungen, Team-Nachrichten.
 * MODULAR: Die Blöcke (Freigaben · Schichten · Team · System)
 * lassen sich per Pfeil-Knöpfen in der Reihenfolge verstellen;
 * die Anordnung bleibt auf dem Gerät gespeichert. Jede Nachricht
 * lässt sich archivieren oder löschen. Ablagen (Stefan, 13.12.2026):
 * Eingang · Archiv · Gelöscht — nichts geht verloren, alles bleibt auf
 * dem Server gespeichert, jederzeit abrufbar und wiederherstellbar.
 * Tippen markiert als gelesen.
 */

const KIND_DOT: Record<string, string> = {
  "chat.message": "#8a8f98",
  "material.request": "#a97b2f",
  "material.status": "#a97b2f",
  "form.submitted": "#7763b4",
  "absence.request": "#b84a72",
  "absence.decision": "#b84a72",
  "correction.request": "#8a8f98",
  "correction.decision": "#8a8f98",
  "device.due": "#7763b4",
  "time.decision": "#8a8f98",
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
  { id: "system", title: "Berichte & System", kinds: ["report", "device.due", "game.reward", "contract.deadline"] },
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

const BOX_LABEL: Record<NotificationBox, string> = { inbox: "Eingang", archive: "Archiv", trash: "Gelöscht" };
type Counts = { inbox: number; archive: number; trash: number; unread: number };
type Act = "read" | "unread" | "archive" | "unarchive" | "delete" | "restore";
const UNDO: Partial<Record<Act, Act>> = { archive: "unarchive", delete: "restore", unarchive: "archive", restore: "delete" };
const DONE_TEXT: Partial<Record<Act, string>> = {
  archive: "Archiviert",
  delete: "In „Gelöscht“ verschoben",
  unarchive: "Zurück im Eingang",
  restore: "Wiederhergestellt",
};

export default function InboxView() {
  const { t: tr } = useT();
  const [box, setBox] = useState<NotificationBox>("inbox");
  const [items, setItems] = useState<AppNotification[]>([]);
  const [counts, setCounts] = useState<Counts>({ inbox: 0, archive: 0, trash: 0, unread: 0 });
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState<ModuleId[]>(DEFAULT_ORDER);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);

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

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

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

  const load = useCallback(async (which: NotificationBox) => {
    const res = await fetch(`/api/notifications?box=${which}`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
      const data = await res.json().catch(() => null);
      if (data) {
        setItems(Array.isArray(data.notifications) ? data.notifications : []);
        if (data.counts) setCounts(data.counts);
      }
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    setLoaded(false);
    void load(box);
    const t = setInterval(() => void load(box), 30_000);
    const onChange = () => void load(box);
    window.addEventListener("schifta:inbox-changed", onChange);
    return () => {
      clearInterval(t);
      window.removeEventListener("schifta:inbox-changed", onChange);
    };
  }, [load, box]);

  async function send(action: string, ids?: string[]) {
    const res = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ids ? { action, ids } : { action }),
    }).catch(() => null);
    const data = res?.ok ? await res.json().catch(() => null) : null;
    if (data?.counts) setCounts(data.counts);
    window.dispatchEvent(new Event("schifta:inbox-changed"));
    return Boolean(res?.ok);
  }

  async function markAllRead() {
    setBusy(true);
    await send("readAll");
    await load(box);
    setBusy(false);
  }

  async function act(n: AppNotification, action: Act) {
    const leaves = action !== "read" && action !== "unread";
    if (leaves) setItems((prev) => prev.filter((x) => x.id !== n.id));
    else {
      const now = new Date().toISOString();
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, readAt: action === "read" ? x.readAt || now : undefined } : x)));
    }
    const ok = await send(action, [n.id]);
    if (!ok) {
      setToast({ text: "Hat nicht geklappt — bitte noch einmal." });
      void load(box);
      return;
    }
    const undo = UNDO[action];
    if (DONE_TEXT[action]) {
      setToast({
        text: tr(`inbox.done.${action}`),
        undo: undo
          ? () => {
              setToast(null);
              void send(undo, [n.id]).then(() => load(box));
            }
          : undefined,
      });
    }
  }

  const unread = counts.unread;
  const grouped = order
    .map((id) => ({
      module: MODULES.find((m) => m.id === id)!,
      entries: items.filter((n) => moduleOf(n.kind) === id),
    }))
    .filter((g) => g.entries.length > 0);

  const row = (n: AppNotification) => (
    <li
      key={n.id}
      className={`flex items-start gap-1 px-3 ${n.readAt || box !== "inbox" ? "" : "inbox-unread"}`}
      style={{ borderRadius: 18 }}
    >
      <button
        onClick={() => box === "inbox" && !n.readAt && void act(n, "read")}
        className="flex min-w-0 flex-1 items-start gap-3.5 py-3.5 text-left transition hover:opacity-75"
      >
        <span
          className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: KIND_DOT[n.kind] || "#a3a3a3", opacity: box === "inbox" ? 1 : 0.45 }}
          aria-hidden
        />
        <span className="min-w-0 flex-1">
          <span className={`block text-[15px] leading-snug tracking-tight ${n.readAt || box !== "inbox" ? "font-medium text-soft" : "font-bold"}`}>
            {n.title}
          </span>
          <span className="mt-0.5 block text-sm leading-snug text-soft">{n.body}</span>
          <span className="mt-1 block text-[14px] text-faint">
            {whenLabel(n.createdAt)}
            {box === "trash" && n.deletedAt ? `, gelöscht ${whenLabel(n.deletedAt).replace(/^Heute, /, "heute ")}` : ""}
          </span>
        </span>
        {!n.readAt && <span className="sr-only">{tr("inbox.unread")}</span>}
      </button>
      <span className="mt-3 flex shrink-0 gap-1">
        {box === "inbox" && (
          <IconBtn label={tr("inbox.archive")} onClick={() => void act(n, "archive")}>
            <path d="M4 7h16M5 7l1 12h12l1-12M9.5 11.5h5" />
          </IconBtn>
        )}
        {box === "archive" && (
          <IconBtn label={tr("inbox.backToInbox")} onClick={() => void act(n, "unarchive")}>
            <path d="M9 14l-4-4 4-4M5 10h9a5 5 0 0 1 0 10h-2" />
          </IconBtn>
        )}
        {box !== "trash" ? (
          <IconBtn label={tr("common.delete")} onClick={() => void act(n, "delete")}>
            <path d="M5 7h14M10 4h4M7 7l1 12h8l1-12" />
          </IconBtn>
        ) : (
          <button
            type="button"
            onClick={() => void act(n, "restore")}
            className="press h-8 rounded-full bg-fill px-3.5 text-[14px] font-semibold text-ink transition hover:opacity-80"
          >
            {tr("inbox.restore")}
          </button>
        )}
      </span>
    </li>
  );

  const empty: Record<NotificationBox, { title: string; sub: string }> = {
    inbox: { title: tr("inbox.emptyInbox"), sub: tr("inbox.emptyInboxSub") },
    archive: { title: tr("inbox.emptyArchive"), sub: tr("inbox.emptyArchiveSub") },
    trash: { title: tr("inbox.emptyTrash"), sub: tr("inbox.emptyTrashSub") },
  };

  return (
    <section className="w-full">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-headline font-bold tracking-tight">{tr("tab.inbox")}</h2>
        {box === "inbox" && unread > 0 && (
          <button
            onClick={markAllRead}
            disabled={busy}
            className="shrink-0 text-sm font-semibold text-soft transition hover:text-ink disabled:opacity-50"
          >
            {tr("inbox.allRead")}
          </button>
        )}
      </div>

      {/* Ablagen als Schieber: Eingang · Archiv · Gelöscht */}
      <div role="tablist" aria-label={tr("inbox.folders")} className="mt-4 inline-flex rounded-full bg-fill p-1">
        {(["inbox", "archive", "trash"] as NotificationBox[]).map((b) => {
          const n = b === "inbox" ? counts.unread : counts[b];
          return (
            <button
              key={b}
              role="tab"
              aria-selected={box === b}
              onClick={() => setBox(b)}
              className={`h-9 rounded-full px-4 text-[14px] font-semibold transition ${
                box === b ? "bg-white text-ink shadow-sm" : "text-soft hover:text-ink"
              }`}
            >
              {tr(`inbox.box.${b}`)}
              {n > 0 && <span className={`ml-1.5 tabular-nums ${box === b ? "text-soft" : "text-faint"}`}>{n}</span>}
            </button>
          );
        })}
      </div>

      {!loaded ? (
        <div className="mt-8">
          <SkeletonRows rows={4} />
        </div>
      ) : items.length === 0 ? (
        <EmptyState title={empty[box].title} sub={empty[box].sub} />
      ) : box !== "inbox" ? (
        <ul className="mt-5 flex flex-col">{items.map(row)}</ul>
      ) : (
        <div className="mt-6 flex flex-col gap-7">
          {grouped.map(({ module, entries }, gi) => {
            const moduleUnread = entries.filter((n) => !n.readAt).length;
            return (
              <div key={module.id}>
                <div className="flex items-center gap-2">
                  <h3 className="text-[15px] font-bold tracking-tight">{tr(`inbox.mod.${module.id}`)}</h3>
                  {moduleUnread > 0 && (
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1 text-[14px] font-bold text-paper">
                      {moduleUnread}
                    </span>
                  )}
                  <span className="ml-auto flex gap-1">
                    <IconBtn label={tr("inbox.moveUp", { title: tr(`inbox.mod.${module.id}`) })} disabled={gi === 0} onClick={() => move(module.id, -1)}>
                      <path d="M12 19V5M5 12l7-7 7 7" />
                    </IconBtn>
                    <IconBtn
                      label={tr("inbox.moveDown", { title: tr(`inbox.mod.${module.id}`) })}
                      disabled={gi === grouped.length - 1}
                      onClick={() => move(module.id, 1)}
                    >
                      <path d="M12 5v14M5 12l7 7 7-7" />
                    </IconBtn>
                  </span>
                </div>
                <ul className="mt-2 flex flex-col">{entries.map(row)}</ul>
              </div>
            );
          })}
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="animate-rise fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+92px)] z-50 mx-auto flex max-w-[420px] items-center gap-3 rounded-full bg-ink py-2.5 pl-5 pr-2.5 text-[14px] font-semibold text-paper shadow-pop lg:bottom-8"
        >
          <span className="min-w-0 flex-1 truncate">{toast.text}</span>
          {toast.undo && (
            <button type="button" onClick={toast.undo} className="h-8 rounded-full px-3.5 text-[14px] font-bold text-paper/90 hover:text-paper">
              {tr("inbox.undo")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="grid h-8 w-8 place-items-center rounded-full text-faint transition hover:bg-fill hover:text-ink active:scale-95 disabled:opacity-30"
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {children}
      </svg>
    </button>
  );
}
