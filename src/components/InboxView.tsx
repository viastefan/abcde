"use client";

import SubFilter from "./SubFilter";
import { everyActive } from "@/lib/active";
import NativeConfirm from "./NativeConfirm";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AppNotification, NotificationBox } from "@/lib/types";
import { EmptyState, SkeletonRows } from "./UiStates";
import Sheet from "./Sheet";
import NoteReply from "./NoteReply";
import { meldeProblem } from "./ProblemHost";
import { useT } from "@/lib/i18n/client";

/**
 * Nachrichten (neu Stefan, 15.12.2026): nach Tagen geordnet, jede Zeile mit
 * ihrem 3D-Zeichen. Am Desktop liest man rechts daneben, am Handy im Blatt.
 * Oben filtert ein Tipp nach Art. Ablagen: Eingang, Archiv, Gelöscht; nichts
 * geht verloren, alles ist wiederherstellbar.
 */

/** Das passende 3D-Zeichen je Art, dieselben wie in der Seitenleiste. */
const KIND_ICON: Record<string, string> = {
  "chat.message": "chat",
  "chat.report": "chat",
  invite: "team",
  "shift.start": "uhr",
  "shift.done": "uhr",
  "shift.reminder": "uhr",
  "task.new": "aufgaben",
  "task.done": "aufgaben",
  "task.review": "aufgaben",
  "wage.paid": "geld",
  "wage.change": "vertrag",
  agreement: "vertrag",
  "time.decision": "uhr",
  "correction.request": "uhr",
  "correction.decision": "uhr",
  assignment: "kalender",
  "cover.assigned": "kalender",
  "swap.request": "kalender",
  "swap.decision": "kalender",
  "shift.request": "kalender",
  "shift.decision": "kalender",
  "plan.release": "kalender",
  "plan.wish": "preise",
  "wish.status": "wunsch",
  "plan.response": "kalender",
  "absence.request": "sanduhr",
  "absence.decision": "sanduhr",
  "material.request": "objekte",
  "material.status": "objekte",
  "staff.data": "geld",
  "insurance.due": "vertrag",
  "incident.new": "krank",
  "incident.status": "krank",
  "form.submitted": "dokumente",
  report: "dokumente",
  "contract.deadline": "vertrag",
  inspection: "kontrolle",
  "geo.flag": "rundgang",
  "location.request": "rundgang",
  "location.decision": "rundgang",
  "handover.note": "objekte",
  "service.due": "kalender",
  "room.done": "freigabe",
  "device.due": "geraet",
  "game.reward": "pokal",
  "market.new": "geld",
  "market.booked": "geld",
  "market.decision": "geld",
  "market.message": "chat",
};

/** Bild zum Hinweis. Schreibt Stefan persönlich, steht dort sein Foto. */
const bild = (kind: string) => (kind === "team.reply" ? "/brand/mail-stefan.png" : `/icons3d/${KIND_ICON[kind] || "glocke"}.png`);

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
      "staff.data",
      "insurance.due",
      "incident.new",
      "incident.status",
      "task.new",
      "task.done",
      "task.review",
      "wage.paid",
      "wage.change",
      "agreement",
      "time.decision",
      "form.submitted",
    ],
  },
  {
    id: "schichten",
    title: "Schichten & Einsätze",
    kinds: ["market.new", "market.booked", "market.decision", "market.message", "assignment", "cover.assigned", "shift.start", "shift.done", "shift.reminder", "plan.release", "plan.response", "geo.flag", "inspection"],
  },
  { id: "team", title: "Team & Chat", kinds: ["chat.message", "chat.report", "invite"] },
  { id: "system", title: "Berichte & System", kinds: ["report", "room.done", "service.due", "device.due", "game.reward", "contract.deadline", "plan.wish", "wish.status", "team.reply"] },
];


const KIND_LABEL: Record<ModuleId, string> = { freigaben: "in.requests", schichten: "in.shifts", team: "in.team", system: "in.reports" };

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
type Act = "read" | "unread" | "important" | "normal" | "archive" | "unarchive" | "delete" | "restore";
const UNDO: Partial<Record<Act, Act>> = { archive: "unarchive", delete: "restore", unarchive: "archive", restore: "delete" };
const DONE_TEXT: Partial<Record<Act, string>> = {
  archive: "Archiviert",
  delete: "In „Gelöscht“ verschoben",
  unarchive: "Zurück im Eingang",
  restore: "Wiederhergestellt",
};

/** Erster Satz der Nachricht für die einzeilige Vorschau. */
function firstSentence(text: string): string {
  const flat = (text || "").replace(/\s+/g, " ").trim();
  // „Dr.", „Nr.", „z. B." beenden keinen Satz.
  const m = flat.match(/^.+?(?<!\b(?:Dr|Nr|Str|St|Prof|ca|bzw|inkl|Tel|z|B))[.!?…](?=\s|$)/);
  return m ? m[0] : flat;
}

/**
 * Mehrere Nachrichten aus demselben Gespräch an einem Tag sind eine Zeile (Stefan, 26.12.2026, 21:43): die neueste steht da, die
 * Anzahl der ungelesenen ersetzt den blauen Punkt. Gleich auf iPhone (InboxPack) und Android.
 */
type Pack = { first: AppNotification; all: AppNotification[] };
const packKey = (n: AppNotification) => (n.kind === "chat.message" ? [n.title, n.ref?.email || "", new Date(n.createdAt).toDateString()].join("|") : n.id);
function packsOf(list: AppNotification[]): Pack[] {
  const at = new Map<string, Pack>();
  for (const n of list) {
    const k = packKey(n), p = at.get(k);
    if (p) p.all.push(n);
    else at.set(k, { first: n, all: [n] });
  }
  return [...at.values()];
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
  const [only, setOnly] = useState<ModuleId | "all">("all");
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AppNotification | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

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
    const t = everyActive(() => void load(box), 30_000);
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

  const [asking, setAsking] = useState(false);
  async function markAllRead() {
    setAsking(false);
    setBusy(true);
    await send("readAll");
    await load(box);
    setBusy(false);
  }

  async function act(n: AppNotification, action: Act) {
    const mark = action === "important" || action === "normal";
    // Was als eine Zeile dasteht, wird auch zusammen gelesen, archiviert oder gelöscht.
    const ids = items.filter((x) => packKey(x) === packKey(n)).map((x) => x.id);
    if (!ids.includes(n.id)) ids.push(n.id);
    const leaves = action !== "read" && action !== "unread" && !mark;
    if (leaves) setItems((prev) => prev.filter((x) => !ids.includes(x.id)));
    else {
      const now = new Date().toISOString();
      setItems((prev) => prev.map((x) => (!ids.includes(x.id) ? x : mark ? { ...x, level: action === "important" ? "wichtig" : undefined } : { ...x, readAt: action === "read" ? x.readAt || now : undefined })));
    }
    const ok = await send(action, ids);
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
              void send(undo, ids).then(() => load(box));
            }
          : undefined,
      });
    }
  }

  const unread = counts.unread;
  const kinds = MODULES.map((m) => ({ id: m.id, n: items.filter((x) => moduleOf(x.kind) === m.id).length })).filter((m) => m.n > 0);
  const shown = only === "all" ? items : items.filter((n) => moduleOf(n.kind) === only);
  // Nach Tagen: Heute, Gestern, dann Früher.
  const dayKey = (iso: string) => new Date(iso).toDateString();
  const todayKey = new Date().toDateString();
  const yesterdayKey = new Date(Date.now() - 86_400_000).toDateString();
  const days = [
    { title: tr("common.today"), list: shown.filter((n) => dayKey(n.createdAt) === todayKey) },
    { title: tr("common.yesterday"), list: shown.filter((n) => dayKey(n.createdAt) === yesterdayKey) },
    { title: tr("in.earlier"), list: shown.filter((n) => ![todayKey, yesterdayKey].includes(dayKey(n.createdAt))) },
  ].filter((d) => d.list.length);

  const liveDetail = detail ? items.find((x) => x.id === detail.id) || detail : null;

  const packFor = (n: AppNotification) => items.filter((x) => packKey(x) === packKey(n));
  const isFresh = (n: AppNotification) => packFor(n).some((x) => !x.readAt);

  /** Desktop: rechts daneben lesen. */
  function pick(n: AppNotification) {
    setOpenId(n.id);
    if (box === "inbox" && isFresh(n)) void act(n, "read");
  }

  function openDetail(n: AppNotification) {
    setDetail(n);
    setDetailOpen(true);
    if (box === "inbox" && isFresh(n)) void act(n, "read");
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
      <div className="nb-acts">
        {box === "inbox" && (
          <ActBtn onClick={() => run(n.readAt ? "unread" : "read")} icon={n.readAt ? <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none" /></> : <><circle cx="12" cy="12" r="8.5" /><path d="M8.4 12.3l2.5 2.5 4.8-5.2" /></>}>
            {tr(n.readAt ? "ia.unread" : "ia.read")}
          </ActBtn>
        )}
        {box === "inbox" && (
          <ActBtn onClick={() => run(n.level ? "normal" : "important")} icon={<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.8v5M12 16v.2" /></>}>
            {tr(n.level ? "ia.normal" : "ia.important")}
          </ActBtn>
        )}
        {box === "inbox" && (
          <ActBtn onClick={() => run("archive")} icon={<path d="M4 7h16M5 7l1 12h12l1-12M9.5 11.5h5" />}>
            {tr("ia.archive")}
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
          <ActBtn onClick={() => run("restore")} icon={<path d="M9 14l-4-4 4-4M5 10h9a5 5 0 0 1 0 10h-2" />}>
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

  const body = (n: AppNotification) => (
    <>
      {(packFor(n).length > 1 ? [...packFor(n)].reverse() : [n]).map((x, _, list) => (
        <p key={x.id} className="whitespace-pre-line text-[17px] font-medium leading-relaxed text-ink [&+p]:mt-3">
          {list.length > 1 && <span className="block text-[14px] text-soft">{whenLabel(x.createdAt)}</span>}
          {x.body}
        </p>
      ))}
      {n.ref?.type === "shift" && (
        <button
          type="button"
          className="sd-main mt-6"
          onClick={() => {
            const r = n.ref!;
            setDetailOpen(false);
            window.setTimeout(() => window.dispatchEvent(new CustomEvent("schifta:shift-detail", { detail: { id: r.id, email: r.email } })), wide ? 0 : 260);
          }}
        >
          {tr("sd.openShift")}
        </button>
      )}
      {n.ref?.type === "autopilot" && (
        <button type="button" className="sd-main mt-6" onClick={() => { setDetailOpen(false); window.dispatchEvent(new CustomEvent("schifta:go", { detail: { section: "assign" } })); }}>
          {tr("sd.openPlan")}
        </button>
      )}
      {n.ref?.type === "agreement" && (
        <button type="button" className="sd-main mt-6" onClick={() => { const id = n.ref!.id; setDetailOpen(false); window.dispatchEvent(new CustomEvent("schifta:go", { detail: { section: "documents" } })); window.setTimeout(() => window.dispatchEvent(new CustomEvent("schifta:agreement", { detail: { id } })), 700); }}>
          {tr("agr.sign")}
        </button>
      )}
      {box !== "trash" && n.replyTo && <NoteReply key={n.id} note={n} onSent={() => window.setTimeout(() => void load(box), 1500)} />}
      {box !== "trash" && n.kind === "team.reply" && (
        <button type="button" className="sd-main mt-6" onClick={() => { setDetailOpen(false); window.setTimeout(() => meldeProblem({ antwort: true }), 260); }}>{tr("chat.answer")}</button>
      )}
      {n.kind === "chat.message" && (
        <button type="button" className={n.replyTo ? "nr-open" : "sd-main mt-6"} onClick={() => { setDetailOpen(false); window.dispatchEvent(new CustomEvent("schifta:go", { detail: { tab: "chat" } })); }}>
          {tr(n.replyTo ? "nr.open" : "chat.answer")}
        </button>
      )}
    </>
  );

  const picked = wide ? shown.find((x) => x.id === openId) || shown[0] || null : null;
  const row = ({ first: n, all }: Pack) => {
    const count = box === "inbox" ? all.filter((x) => !x.readAt).length : 0;
    const fresh = count > 0;
    return (
      <li key={n.id}>
        <button type="button" onClick={() => (wide ? pick(n) : openDetail(n))} className={`nb-row ${fresh ? "is-new" : ""} ${picked && all.some((x) => x.id === picked.id) ? "is-on" : ""}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <span className="nb-ic"><img src={bild(n.kind)} alt="" aria-hidden /></span>
          <span className="min-w-0 flex-1">
            {n.level && box === "inbox" && <em className={`nb-level ${n.level === "dringend" ? "is-hot" : ""}`}>{tr(`inbox.${n.level}`)}</em>}
            <span className="nb-top"><b>{n.title}</b><time>{whenLabel(n.createdAt).replace(/ Uhr$/, "").replace(/^Heute, /, "")}</time></span>
            <span className="nb-text">{firstSentence(n.body)}</span>
          </span>
          {fresh && (count > 1 ? <i className="nb-count">{count}<span className="sr-only"> {tr("inbox.unread")}</span></i> : <><i className="nb-dot" aria-hidden /><span className="sr-only">{tr("inbox.unread")}</span></>)}
        </button>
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
      <NativeConfirm open={asking} title={tr("inbox.askAll")} message={tr("inbox.askAllText", { n: unread })} confirmLabel={tr("inbox.allRead")} cancelLabel={tr("common.cancel")} onConfirm={() => void markAllRead()} onCancel={() => setAsking(false)} />
      <div className="inbox-kopf flex items-baseline justify-between gap-3">
        <h2 className="page-title">{tr("tab.inbox")}</h2>
        {box === "inbox" && unread > 0 && (
          <button
            onClick={() => setAsking(true)}
            disabled={busy}
            className="shrink-0 min-h-11 text-[15px] font-semibold text-soft transition hover:text-ink disabled:opacity-50"
          >
            {tr("inbox.allRead")}
          </button>
        )}
      </div>

      {/* Ablagen: Eingang · Archiv · Gelöscht — die aktive trägt die gleitende Pille. */}
      <div className="fold-row mt-4">
        <FolderTabs box={box} onChange={switchBox} counts={counts} label={tr("inbox.folders")} name={(b) => tr(`inbox.box.${b}`)} />
        {/* Art der Nachricht: eine Kapsel neben den Ablagen statt einer zweiten Reiter-Reihe (SubFilter). */}
        {loaded && items.length > 0 && kinds.length > 1 && <SubFilter inline bare label={tr("in.kind")} value={only} base="all" options={[{ id: "all", label: tr("in.all") }, ...kinds.map((k) => ({ id: k.id, label: tr(KIND_LABEL[k.id]), n: k.n }))]} onPick={(id) => setOnly(id as ModuleId | "all")} />}
      </div>

      {!loaded ? (
        <div className="mt-8">
          <SkeletonRows rows={4} />
        </div>
      ) : items.length === 0 ? (
        <EmptyState title={empty[box].title} sub={empty[box].sub} icon="chat" />
      ) : (
        <div className="nb">
          <div className="nb-side">
            {days.map((d) => (
              <section key={d.title}>
                <h3>{d.title}</h3>
                <ul>{packsOf(d.list).map(row)}</ul>
              </section>
            ))}
          </div>
          {wide && (
            <article className="nb-main">
              {picked ? (
                <div key={picked.id} className="nb-read">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={bild(picked.kind)} alt="" aria-hidden />
                  <h3>{picked.title}</h3>
                  {packFor(picked).length < 2 && <p className="nb-when">{when(picked)}</p>}
                  {body(picked)}
                  <div className="mt-8">{actions(picked, () => undefined)}</div>
                </div>
              ) : (
                <div className="nb-none">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icons3d/glocke.png" alt="" aria-hidden />
                  <p>{tr("in.pick")}</p>
                </div>
              )}
            </article>
          )}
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
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={bild(liveDetail.kind)} alt="" aria-hidden className="h-16 w-16 object-contain" />
            <h3 className="mt-4 pr-10 text-[26px] font-extrabold leading-tight tracking-tight">{liveDetail.title}</h3>
            {packFor(liveDetail).length < 2 && <p className="mb-5 mt-1.5 text-[15px] font-semibold text-soft">{when(liveDetail)}</p>}
            {body(liveDetail)}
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

function ActBtn({
  onClick,
  icon,
  children,
}: {
  onClick: () => void;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="nb-act"
    >
      {icon && (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          {icon}
        </svg>
      )}
      {children}
    </button>
  );
}
