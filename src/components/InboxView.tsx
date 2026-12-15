"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { AppNotification, NotificationBox } from "@/lib/types";
import { EmptyState, SkeletonRows } from "./UiStates";
import Sheet from "./Sheet";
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
 *
 * Neu (13.12.2026): jede Zeile zeigt oben den Titel und darunter genau
 * einen Satz der Nachricht, einzeilig. Ein Tipp auf die Zeile fährt sie
 * an Ort und Stelle aus (Höhe animiert, Apples Kurve), der runde Pfeil
 * rechts öffnet die Nachricht mit allen Details im Sheet. Die Ablagen
 * oben tragen eine gleitende Pille hinter der aktiven Ablage.
 */

const KIND_DOT: Record<string, string> = {
  "chat.message": "#1a1916",
  "material.request": "#d6a400",
  "material.status": "#d6a400",
  "form.submitted": "#6b6560",
  "absence.request": "#b84a72",
  "absence.decision": "#b84a72",
  "correction.request": "#8a8f98",
  "correction.decision": "#8a8f98",
  "device.due": "#6b6560",
  "time.decision": "#8a8f98",
  inspection: "#f1ece3",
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
      "shift.request",
      "shift.decision",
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

const EASE = "cubic-bezier(.32,.72,0,1)";
const EXPAND_MS = 420;

/** Erster Satz der Nachricht für die einzeilige Vorschau. */
function firstSentence(text: string): string {
  const flat = (text || "").replace(/\s+/g, " ").trim();
  const m = flat.match(/^.+?[.!?…](?=\s|$)/);
  return m ? m[0] : flat;
}

function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Fährt seinen Inhalt in der Höhe aus und ein: scrollHeight messen,
 *  Höhe animieren, danach auf „auto“ (wächst mit dem Inhalt mit). */
function Expand({ open, children }: { open: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const prev = useRef(open);
  const [mounted, setMounted] = useState(open);

  useLayoutEffect(() => {
    if (open && !mounted) setMounted(true);
  }, [open, mounted]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prev.current === open) {
      // Erster Lauf oder nichts geändert: Endzustand ohne Bewegung.
      el.style.height = open ? "auto" : "0px";
      el.style.opacity = open ? "1" : "0";
      return;
    }
    if (open && !mounted) return; // Inhalt erst einhängen, dann messen.
    prev.current = open;
    const still = reducedMotion();
    let done = 0;
    if (open) {
      if (still) {
        el.style.height = "auto";
        el.style.opacity = "1";
        return;
      }
      el.style.transition = "none";
      el.style.height = "0px";
      el.style.opacity = "0";
      const target = el.scrollHeight;
      void el.offsetHeight;
      el.style.transition = `height ${EXPAND_MS}ms ${EASE}, opacity 260ms ease`;
      el.style.height = `${target}px`;
      el.style.opacity = "1";
      done = window.setTimeout(() => {
        if (ref.current) {
          ref.current.style.transition = "none";
          ref.current.style.height = "auto";
        }
      }, EXPAND_MS + 20);
    } else {
      if (still) {
        el.style.height = "0px";
        el.style.opacity = "0";
        setMounted(false);
        return;
      }
      el.style.transition = "none";
      el.style.height = `${el.scrollHeight}px`;
      void el.offsetHeight;
      el.style.transition = `height ${EXPAND_MS}ms ${EASE}, opacity 200ms ease`;
      el.style.height = "0px";
      el.style.opacity = "0";
      done = window.setTimeout(() => setMounted(false), EXPAND_MS + 20);
    }
    return () => window.clearTimeout(done);
  }, [open, mounted]);

  return (
    <div ref={ref} className="inbox-expand" aria-hidden={!open} style={{ visibility: open || mounted ? undefined : "hidden" }}>
      {(open || mounted) && children}
    </div>
  );
}

const BOXES: NotificationBox[] = ["inbox", "archive", "trash"];

/** Ablagen mit gleitender Pille hinter der aktiven Ablage. */
function FolderTabs({
  box,
  onChange,
  counts,
  label,
  name,
}: {
  box: NotificationBox;
  onChange: (b: NotificationBox) => void;
  counts: Counts;
  label: string;
  name: (b: NotificationBox) => string;
}) {
  const wrap = useRef<HTMLDivElement | null>(null);
  const btns = useRef<Partial<Record<NotificationBox, HTMLButtonElement | null>>>({});
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  const [ready, setReady] = useState(false);

  const measure = useCallback(() => {
    const b = btns.current[box];
    if (!b) return;
    setPill({ x: b.offsetLeft, w: b.offsetWidth });
  }, [box]);

  useLayoutEffect(() => {
    measure();
  }, [measure, counts, name]);

  useEffect(() => {
    const r = requestAnimationFrame(() => setReady(true));
    const el = wrap.current;
    if (!el || typeof ResizeObserver === "undefined") return () => cancelAnimationFrame(r);
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => {
      cancelAnimationFrame(r);
      ro.disconnect();
    };
  }, [measure]);

  return (
    <div ref={wrap} role="tablist" aria-label={label} className="inbox-tabs relative mt-4 inline-flex rounded-full bg-fill p-1">
      {pill && (
        <span
          aria-hidden
          className={`inbox-tab-pill absolute bottom-1 top-1 rounded-full bg-ink ${ready ? "is-ready" : ""}`}
          style={{ transform: `translateX(${pill.x}px)`, width: pill.w, left: 0 }}
        />
      )}
      {BOXES.map((b) => {
        const n = b === "inbox" ? counts.unread : counts[b];
        const on = box === b;
        return (
          <button
            key={b}
            ref={(el) => {
              btns.current[b] = el;
            }}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(b)}
            className={`inbox-tab relative z-[1] h-9 rounded-full px-4 text-[14px] font-semibold ${
              on ? "text-paper" : "text-soft hover:text-ink"
            } ${on && !pill ? "bg-ink" : ""}`}
          >
            {name(b)}
            {n > 0 && <span className={`ml-1.5 tabular-nums ${on ? "opacity-80" : "text-faint"}`}>{n}</span>}
          </button>
        );
      })}
    </div>
  );
}

export default function InboxView() {
  const { t: tr } = useT();
  const [box, setBox] = useState<NotificationBox>("inbox");
  const [items, setItems] = useState<AppNotification[]>([]);
  const [counts, setCounts] = useState<Counts>({ inbox: 0, archive: 0, trash: 0, unread: 0 });
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState<ModuleId[]>(DEFAULT_ORDER);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AppNotification | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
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
      setToast({ text: tr("inbox.failed") });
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

  const liveDetail = detail ? items.find((x) => x.id === detail.id) || detail : null;

  function toggle(n: AppNotification) {
    setOpenId((cur) => (cur === n.id ? null : n.id));
    if (box === "inbox" && !n.readAt) void act(n, "read");
  }

  function openDetail(n: AppNotification) {
    setDetail(n);
    setDetailOpen(true);
    if (box === "inbox" && !n.readAt) void act(n, "read");
  }

  function switchBox(b: NotificationBox) {
    setOpenId(null);
    setBox(b);
  }

  /** Aktionen einer Nachricht — gleich in der ausgefahrenen Zeile und im Sheet. */
  const actions = (n: AppNotification, after?: () => void) => {
    const run = (a: Act) => {
      after?.();
      void act(n, a);
    };
    return (
      <div className="flex flex-wrap gap-2">
        {box === "inbox" && (
          <ActBtn onClick={() => run(n.readAt ? "unread" : "read")} icon={<circle cx="12" cy="12" r="4.5" />}>
            {n.readAt ? tr("inbox.markUnread") : tr("inbox.markRead")}
          </ActBtn>
        )}
        {box === "inbox" && (
          <ActBtn onClick={() => run("archive")} icon={<path d="M4 7h16M5 7l1 12h12l1-12M9.5 11.5h5" />}>
            {tr("inbox.archive")}
          </ActBtn>
        )}
        {box === "archive" && (
          <ActBtn onClick={() => run("unarchive")} icon={<path d="M9 14l-4-4 4-4M5 10h9a5 5 0 0 1 0 10h-2" />}>
            {tr("inbox.backToInbox")}
          </ActBtn>
        )}
        {box !== "trash" ? (
          <ActBtn onClick={() => run("delete")} icon={<path d="M5 7h14M10 4h4M7 7l1 12h8l1-12" />}>
            {tr("common.delete")}
          </ActBtn>
        ) : (
          <ActBtn strong onClick={() => run("restore")} icon={<path d="M9 14l-4-4 4-4M5 10h9a5 5 0 0 1 0 10h-2" />}>
            {tr("inbox.restore")}
          </ActBtn>
        )}
      </div>
    );
  };

  const when = (n: AppNotification) =>
    `${whenLabel(n.createdAt)}${
      box === "trash" && n.deletedAt ? `, ${tr("inbox.deletedAt", { when: whenLabel(n.deletedAt).replace(/^Heute, /, "heute ") })}` : ""
    }`;

  const row = (n: AppNotification) => {
    const unreadRow = !n.readAt && box === "inbox";
    const isOpen = openId === n.id;
    return (
      <li key={n.id} className={`inbox-row ${unreadRow ? "inbox-unread" : ""} ${isOpen ? "is-open" : ""}`}>
        <div className="flex items-center gap-2 pl-3.5 pr-2">
          <button
            type="button"
            onClick={() => toggle(n)}
            aria-expanded={isOpen}
            aria-label={`${n.title}. ${isOpen ? tr("inbox.collapse") : tr("inbox.expand")}`}
            className="flex min-w-0 flex-1 items-start gap-3 py-3.5 text-left"
          >
            <span
              className="mt-[7px] h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: KIND_DOT[n.kind] || "#8a8f98", opacity: box === "inbox" ? 1 : 0.45 }}
              aria-hidden
            />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2">
                <span className={`min-w-0 flex-1 truncate text-[16px] leading-snug tracking-tight ${unreadRow ? "font-extrabold text-ink" : "font-bold text-ink/80"}`}>
                  {n.title}
                </span>
                <span className="shrink-0 text-[14px] font-medium tabular-nums text-faint">
                  {whenLabel(n.createdAt).replace(/ Uhr$/, "")}
                </span>
              </span>
              <span className={`inbox-excerpt mt-0.5 block truncate text-[15px] font-medium leading-snug text-soft ${isOpen ? "is-hidden" : ""}`}>
                {firstSentence(n.body)}
              </span>
            </span>
            {unreadRow && <span className="sr-only">{tr("inbox.unread")}</span>}
          </button>
          <button
            type="button"
            onClick={() => openDetail(n)}
            aria-label={tr("inbox.details")}
            title={tr("inbox.details")}
            className="inbox-chev grid h-9 w-9 shrink-0 place-items-center rounded-full bg-fill text-ink"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
        <Expand open={isOpen}>
          <div className="pb-4 pl-[38px] pr-4">
            <p className="whitespace-pre-line text-[16px] font-medium leading-relaxed text-ink">{n.body}</p>
            <p className="mt-2 text-[14px] font-medium text-faint">{when(n)}</p>
            <div className="mt-3.5">{actions(n, () => setOpenId(null))}</div>
          </div>
        </Expand>
      </li>
    );
  };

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

      {/* Ablagen: Eingang · Archiv · Gelöscht — die aktive trägt die gleitende Pille. */}
      <FolderTabs box={box} onChange={switchBox} counts={counts} label={tr("inbox.folders")} name={(b) => tr(`inbox.box.${b}`)} />

      {!loaded ? (
        <div className="mt-8">
          <SkeletonRows rows={4} />
        </div>
      ) : items.length === 0 ? (
        <EmptyState title={empty[box].title} sub={empty[box].sub} />
      ) : box !== "inbox" ? (
        <ul className="mt-5 flex flex-col gap-1.5">{items.map(row)}</ul>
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
                <ul className="mt-2 flex flex-col gap-1.5">{entries.map(row)}</ul>
              </div>
            );
          })}
        </div>
      )}

      <Sheet
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        label={tr("inbox.detailTitle")}
        title={liveDetail?.title || tr("inbox.detailTitle")}
      >
        {liveDetail && (
          <div className="pb-2">
            <h3 className="pr-10 text-[22px] font-bold leading-tight tracking-tight">{liveDetail.title}</h3>
            <p className="mt-2 flex items-center gap-2 text-[14px] font-medium text-soft">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: KIND_DOT[liveDetail.kind] || "#8a8f98" }}
                aria-hidden
              />
              <span className="min-w-0">
                {tr(`inbox.mod.${moduleOf(liveDetail.kind)}`)}, {when(liveDetail)}
              </span>
            </p>
            <p className="mt-5 whitespace-pre-line text-[16px] font-medium leading-relaxed text-ink">{liveDetail.body}</p>
            {liveDetail.ref?.type === "shift" && (
              <button
                type="button"
                className="sd-main mt-6"
                onClick={() => {
                  const r = liveDetail.ref!;
                  setDetailOpen(false);
                  window.setTimeout(() => window.dispatchEvent(new CustomEvent("schifta:shift-detail", { detail: { id: r.id, email: r.email } })), 260);
                }}
              >
                {tr("sd.openShift")}
              </button>
            )}
            <div className="mt-7">{actions(liveDetail, () => setDetailOpen(false))}</div>
          </div>
        )}
      </Sheet>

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

function ActBtn({
  onClick,
  icon,
  strong,
  children,
}: {
  onClick: () => void;
  icon?: React.ReactNode;
  strong?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inbox-act inline-flex h-10 items-center gap-2 rounded-full px-4 text-[15px] font-semibold ${
        strong ? "bg-ink text-paper" : "bg-fill text-ink"
      }`}
    >
      {icon && (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          {icon}
        </svg>
      )}
      {children}
    </button>
  );
}
