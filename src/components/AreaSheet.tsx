"use client";

import { useT } from "@/lib/i18n/client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Sheet from "./Sheet";
import { TaskIcon, taskIconColor, taskIconTint } from "@/lib/taskicons";
import { downscale } from "@/lib/photo";
import { enqueueAreaAction, wireAreaQueue } from "@/lib/areaqueue";
import type { AreaNoteKind, AreaPhoto, Task, TaskArea, TaskIssue } from "@/lib/types";

/**
 * Bereichs-Sheet (Master-Prompt 13.12.2026): ein Bereich antippen →
 * der Arbeitsplatz für genau diesen Bereich. Offene Punkte oben, dann
 * Fotos (ansehen, wischen, aufnehmen), Notizen (lesen, schreiben,
 * 15 Minuten änderbar) und der Verlauf des Bereichs. Unten die eine
 * Aktion „Erledigt" — belegt mit Foto (empfohlen) und kurzer Notiz.
 *
 * Eine Ansicht auf dieselbe Aufgabe (PATCH /api/tasks), keine zweite
 * Datenhaltung. Ohne Netz geht alles in die Warteschlange
 * (lib/areaqueue.ts) mit der Geräte-Zeit.
 *
 * Ebenen im Sheet: zurück nur über den runden Pfeil oben links.
 */

export type Viewer = { email: string; isLead: boolean };

type View =
  | { k: "main" }
  | { k: "photo"; index: number }
  | { k: "note" }
  | { k: "resolve"; issueId?: string }
  | { k: "reopen"; issueId: string };

const RED = "#e5484d";
const RED_TINT = "rgba(229,72,77,.14)";
const LIVE_TINT = "rgba(79, 117, 163,.14)";

const NOTE_KINDS: { key: AreaNoteKind; label: string; tone: string }[] = [
  { key: "hinweis", label: "Hinweis", tone: "teal" },
  { key: "uebergabe", label: "Übergabe", tone: "violet" },
  { key: "frage", label: "Frage", tone: "blue" },
  { key: "schaden", label: "Schaden", tone: "red" },
];
const kindOf = (k: AreaNoteKind) => NOTE_KINDS.find((n) => n.key === k) || NOTE_KINDS[0];

type TFn = (key: string, vars?: Record<string, string | number>) => string;
/** Name der Notiz-Art (Schlüssel bleibt gleich, nur das Wort wird übersetzt). */
const kindWord = (t: TFn, k: AreaNoteKind) => t(`area.kind.${kindOf(k).key}`);
const photoWord = (t: TFn, k: AreaPhoto["kind"]) => t(`area.photo.${k}`);

function fmtTime(iso: string, tr: TFn, locale: string): string {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  const t = tr("time.clock", { time: d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false }) });
  return today ? t : `${d.toLocaleDateString(locale, { day: "numeric", month: "short" })}, ${t}`;
}
const first = (name: string) => name.split(" ")[0] || name;

function Ico({ children, size = 18, sw = 2 }: { children: ReactNode; size?: number; sw?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}
const CAMERA = (
  <>
    <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h1.6l1.7-2.4A1.5 1.5 0 0 1 10 3.8h4a1.5 1.5 0 0 1 1.2.8L16.9 7h1.6A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5z" />
    <circle cx="12" cy="12.6" r="3.4" />
  </>
);
const WARN = (
  <>
    <path d="M12 9v4M12 17h.01" />
    <path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
  </>
);

/** Foto mit ruhigem Platzhalter: bis es geladen ist, hält das Bereichs-Icon die Fläche. */
function Shot({ src, icon, className = "", alt = "" }: { src: string; icon: string; className?: string; alt?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <span className={`relative block overflow-hidden ${className}`} style={{ backgroundColor: taskIconTint(icon) }}>
      <span className="absolute inset-0 grid place-items-center" style={{ color: taskIconColor(icon), opacity: ok ? 0 : 0.7, transition: "opacity .25s ease" }}>
        <TaskIcon icon={icon} size={24} />
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        onLoad={() => setOk(true)}
        className="absolute inset-0 h-full w-full object-cover"
        style={{ opacity: ok ? 1 : 0, transition: "opacity .25s ease" }}
      />
    </span>
  );
}

function RoundBack({ onClick }: { onClick: () => void }) {
  const { t } = useT();
  return (
    <button type="button" onClick={onClick} aria-label={t("area.back")} className="area-round press grid h-10 w-10 shrink-0 place-items-center rounded-full">
      <Ico size={18} sw={2.4}>
        <path d="M15 5l-7 7 7 7" />
      </Ico>
    </button>
  );
}

export default function AreaSheet({
  open,
  onClose,
  task,
  area,
  viewer,
  onChanged,
  onDone,
  startIssueId,
}: {
  /** Direkt in den Erledigt-Fluss dieses Punkts springen. */
  startIssueId?: string;
  open: boolean;
  onClose: () => void;
  task: Task;
  area: TaskArea;
  viewer?: Viewer;
  onChanged: () => Promise<void> | void;
  /** Nach einem erfolgreichen „Erledigt" — draußen leuchtet die Zeile kurz auf. */
  onDone?: (what: "area" | "issue") => void;
}) {
  const { t: tr, locale } = useT();
  const me = (viewer?.email || "").toLowerCase();
  const isLead = Boolean(viewer?.isLead);
  const canWork = isLead || (Boolean(me) && task.forEmail === me);
  const objectName = task.siteName || task.title;

  const [view, setView] = useState<View>({ k: "main" });
  const [dir, setDir] = useState<1 | -1>(1);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [success, setSuccess] = useState(false);
  // Entwürfe
  const [photo, setPhoto] = useState<string | undefined>();
  const [text, setText] = useState("");
  const [noteKind, setNoteKind] = useState<AreaNoteKind>("hinweis");
  const [editId, setEditId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const quickRef = useRef<HTMLInputElement>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());

  useEffect(() => wireAreaQueue(), []);
  useEffect(() => {
    if (!open) return;
    setDir(1);
    setView(startIssueId ? { k: "resolve", issueId: startIssueId } : { k: "main" });
    setMsg("");
    setSuccess(false);
  }, [open, startIssueId]);

  const issues = useMemo(() => (task.issues || []).filter((i) => i.areaId === area.id), [task.issues, area.id]);
  const openIssues = issues.filter((i) => !i.resolvedAt);
  const photos = area.photos?.length ? area.photos : area.photoUrl ? [{ id: "legacy", url: area.photoUrl, kind: "kontrolle" as const, by: area.doneBy || "", byEmail: "", at: area.doneAt || task.createdAt }] : [];
  const notes = area.notes || [];

  // Neue Einträge weich einblenden: was beim letzten Stand nicht da war.
  const seen = useRef<Set<string> | null>(null);
  const idKey = [...photos.map((p) => p.id), ...notes.map((n) => n.id), ...issues.map((i) => i.id)].join(",");
  useEffect(() => {
    const ids = new Set(idKey ? idKey.split(",") : []);
    if (seen.current) {
      const add = [...ids].filter((id) => !seen.current!.has(id));
      if (add.length) {
        setFresh(new Set(add));
        const t = window.setTimeout(() => setFresh(new Set()), 700);
        seen.current = ids;
        return () => window.clearTimeout(t);
      }
    }
    seen.current = ids;
  }, [idKey]);

  function go(next: View, d: 1 | -1 = 1) {
    setDir(d);
    setMsg("");
    setView(next);
  }
  function back() {
    setPhoto(undefined);
    setText("");
    setEditId(null);
    go({ k: "main" }, -1);
  }

  async function send(body: Record<string, unknown>): Promise<"ok" | "queued" | false> {
    setBusy(true);
    setMsg("");
    const payload = { id: task.id, ...body };
    let res: Response | null = null;
    if (typeof navigator === "undefined" || navigator.onLine) {
      res = await fetch("/api/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }).catch(() => null);
    }
    if (!res) {
      setBusy(false);
      if (enqueueAreaAction(payload)) {
        setMsg(tr("task.savedOffline"));
        return "queued";
      }
      setMsg(tr("area.noSpace"));
      return false;
    }
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setBusy(false);
      setMsg((d as { error?: string }).error || tr("task.checkFailed"));
      return false;
    }
    await onChanged();
    window.dispatchEvent(new CustomEvent("schifta:tasks-changed"));
    setBusy(false);
    return "ok";
  }

  async function pick(e: React.ChangeEvent<HTMLInputElement>, then?: (url: string) => void) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const url = await downscale(file);
      if (then) then(url);
      else setPhoto(url);
    } catch {
      setMsg(tr("area.photoUnreadable"));
    }
  }

  async function quickPhoto(url: string) {
    await send({ action: "areaPhoto", areaId: area.id, photo: url });
  }

  async function saveNote() {
    const r = editId
      ? await send({ action: "editNote", areaId: area.id, noteId: editId, text })
      : await send({ action: "areaNote", areaId: area.id, text, kind: noteKind, ...(photo ? { photo } : {}) });
    if (r) back();
  }

  /** Erledigt: kurze Erfolgs-Bewegung, dann gleitet das Sheet hinaus. */
  async function confirmDone(issueId?: string) {
    const body = issueId
      ? { action: "resolveIssue", issueId, ...(photo ? { photo } : {}), ...(text.trim() ? { note: text } : {}) }
      : { action: "toggle", areaId: area.id, done: true, ...(photo ? { photo } : {}), ...(text.trim() ? { note: text } : {}) };
    const r = await send(body);
    if (!r) return;
    setSuccess(true);
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(
      () => {
        setPhoto(undefined);
        setText("");
        onDone?.(issueId ? "issue" : "area");
        // Noch offene Punkte? Dann zurück in den Bereich statt schließen.
        if (issueId && openIssues.length > 1) {
          setSuccess(false);
          go({ k: "main" }, -1);
        } else onClose();
      },
      reduce ? 0 : 380,
    );
  }

  async function reopenArea() {
    await send({ action: "toggle", areaId: area.id, done: false });
  }

  async function reopenIssue(issueId: string) {
    const r = await send({ action: "reopenIssue", issueId, reason: text });
    if (r) back();
  }

  const statusChip = (
    <span
      className={`tg ${area.done || success ? "tg-green" : openIssues.length ? "tg-red" : "tg-grey"} inline-flex h-9 items-center gap-1.5 rounded-full pl-2.5 pr-3.5 text-[14.5px] font-semibold`}
    >
      {area.done || success ? (
        <svg key={success ? "s" : "d"} className="tg-ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 12.5l5 5L20 6.5" className="animate-checkdraw" />
        </svg>
      ) : openIssues.length ? (
        <span className="tg-ic flex"><Ico size={16}>{WARN}</Ico></span>
      ) : (
        <span className="tg-ic block h-2.5 w-2.5 rounded-full bg-current" />
      )}
      {area.done || success ? tr("task.done") : openIssues.length ? tr("tasks.nOpen", { n: openIssues.length }) : tr("area.open")}
    </span>
  );

  const head = (
    <div className="flex items-center gap-3.5 pr-10">
      <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full" style={area.done ? { backgroundColor: taskIconColor(area.icon), color: "#fff" } : { backgroundColor: taskIconTint(area.icon), color: taskIconColor(area.icon) }}>
        <TaskIcon icon={area.icon} size={27} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[24px] font-bold leading-tight tracking-[-0.02em]">{area.label}</h2>
        <p className="truncate text-[15px] font-medium text-soft">{objectName}</p>
      </div>
    </div>
  );

  const doneFlow = view.k === "resolve";
  const target = view.k === "resolve" && view.issueId ? issues.find((i) => i.id === view.issueId) : undefined;

  // ── Ebenen ──
  let content: ReactNode;
  if (view.k === "photo") {
    content = (
      <div key="photo" className={`area-view ${dir > 0 ? "from-right" : "from-left"}`}>
        <div className="flex items-center gap-3">
          <RoundBack onClick={back} />
          <p className="min-w-0 flex-1 truncate text-[17px] font-bold">{area.label}</p>
        </div>
        <div
          data-hscroll
          className="area-carousel mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto"
          ref={(el) => {
            if (el && el.dataset.init !== String(view.index)) {
              el.dataset.init = String(view.index);
              el.scrollLeft = view.index * (el.clientWidth + 12);
            }
          }}
        >
          {photos.map((p) => (
            <figure key={p.id} className="w-full shrink-0 snap-center">
              <Shot src={p.url} icon={area.icon} className="aspect-[3/4] max-h-[58dvh] w-full rounded-[24px]" alt={`${photoWord(tr, p.kind)} ${area.label}`} />
              <figcaption className="mt-3 flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                <span className={`tg ${p.kind === "schaden" ? "tg-red" : p.kind === "nachweis" ? "tg-green" : p.kind === "soll" ? "tg-blue" : "tg-grey"} rounded-full px-3 py-1.5`}>
                  {photoWord(tr, p.kind)}
                </span>
                <span className="text-soft">
                  {p.by ? `${first(p.by)}, ` : ""}
                  {fmtTime(p.at, tr, locale)}
                  {p.offline ? tr("area.offlineTaken") : ""}
                </span>
              </figcaption>
              {p.note && <p className="mt-1.5 text-[15.5px] font-medium leading-snug">{p.note}</p>}
            </figure>
          ))}
        </div>
      </div>
    );
  } else if (view.k === "note") {
    content = (
      <div key="note" className={`area-view ${dir > 0 ? "from-right" : "from-left"}`}>
        <div className="flex items-center gap-3">
          <RoundBack onClick={back} />
          <p className="min-w-0 flex-1 truncate text-[17px] font-bold">{editId ? tr("area.editNote") : tr("area.noteFor", { area: area.label })}</p>
        </div>
        {!editId && (
          <div className="mt-4 flex flex-wrap gap-2">
            {NOTE_KINDS.map((k) => (
              <button
                key={k.key}
                type="button"
                onClick={() => setNoteKind(k.key)}
                className={`press inline-flex h-9 items-center gap-2 rounded-full pl-3 pr-3.5 text-[14.5px] font-semibold transition tg-${k.tone} ${noteKind === k.key ? "tg" : "bg-fill text-soft"}`}
              >
                <span className="tg-ic block h-2 w-2 rounded-full bg-current" />
                {kindWord(tr, k.key)}
              </button>
            ))}
          </div>
        )}
        <textarea
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={400}
          rows={4}
          placeholder={noteKind === "schaden" ? tr("area.ph.schaden") : noteKind === "frage" ? tr("area.ph.frage") : noteKind === "uebergabe" ? tr("area.ph.uebergabe") : tr("area.ph.hinweis")}
          className="shift-input mt-3 w-full resize-none rounded-[20px] px-4 py-3 text-[16px] font-medium leading-snug outline-none"
        />
        {!editId && (
          <div className="mt-3 flex items-center gap-3">
            {photo ? (
              <button type="button" onClick={() => setPhoto(undefined)} className="press relative" aria-label={tr("area.removePhoto")}>
                <Shot src={photo} icon={area.icon} className="h-16 w-16 rounded-[16px]" />
                <span className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-[#0a132a] text-white">
                  <Ico size={11} sw={3}>
                    <path d="M6 6l12 12M18 6L6 18" />
                  </Ico>
                </span>
              </button>
            ) : (
              <button type="button" onClick={() => fileRef.current?.click()} className="press inline-flex h-11 items-center gap-2 rounded-full bg-fill px-4 text-[15px] font-semibold">
                <Ico size={18}>{CAMERA}</Ico>
                {tr("area.addPhoto")}
              </button>
            )}
          </div>
        )}
      </div>
    );
  } else if (view.k === "reopen") {
    content = (
      <div key="reopen" className={`area-view ${dir > 0 ? "from-right" : "from-left"}`}>
        <div className="flex items-center gap-3">
          <RoundBack onClick={back} />
          <p className="min-w-0 flex-1 truncate text-[17px] font-bold">{tr("area.reopen")}</p>
        </div>
        <textarea
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          rows={3}
          placeholder={tr("area.reopenPh")}
          className="shift-input mt-4 w-full resize-none rounded-[20px] px-4 py-3 text-[16px] font-medium leading-snug outline-none"
        />
      </div>
    );
  } else if (doneFlow) {
    content = (
      <div key="resolve" className={`area-view ${dir > 0 ? "from-right" : "from-left"}`}>
        <div className="flex items-center gap-3">
          <RoundBack onClick={back} />
          <p className="min-w-0 flex-1 truncate text-[17px] font-bold">{target ? target.text : tr("task.areaDone", { area: area.label })}</p>
          {statusChip}
        </div>
        {/* Nachweis-Foto: vorausgewählt und groß — der empfohlene Weg. */}
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className={`press area-proof relative mt-4 block w-full overflow-hidden rounded-[26px] text-left ${success ? "is-success" : ""}`}
          aria-label={photo ? tr("area.retakePhoto") : tr("area.takeProof")}
        >
          {photo ? (
            <Shot src={photo} icon={area.icon} className="aspect-[4/3] w-full" />
          ) : (
            <span className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3" style={{ backgroundColor: taskIconTint(area.icon), color: taskIconColor(area.icon) }}>
              <span className="grid h-16 w-16 place-items-center rounded-full bg-white/70 dark:bg-black/20">
                <Ico size={28} sw={1.9}>
                  {CAMERA}
                </Ico>
              </span>
              <span className="text-[17px] font-bold text-ink">{tr("area.takeProof")}</span>
            </span>
          )}
          {success && (
            <span className="area-success absolute inset-0 grid place-items-center">
              <span className="grid h-20 w-20 place-items-center rounded-full bg-live text-white">
                <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M4 12.5l5 5L20 6.5" className="animate-checkdraw" />
                </svg>
              </span>
            </span>
          )}
        </button>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={300}
          placeholder={tr("area.shortNote")}
          className="shift-input mt-3 h-12 w-full rounded-[18px] px-4 text-[16px] font-medium outline-none"
        />
      </div>
    );
  } else {
    content = (
      <div key="main" className={`area-view ${dir > 0 ? "from-right" : "from-left"}`}>
        {head}
        <div className="mt-3 flex flex-wrap gap-2">
          {statusChip}
          {area.done && area.doneBy && (
            <span className="inline-flex h-9 items-center rounded-full bg-fill px-3.5 text-[14.5px] font-semibold">
              {first(area.doneBy)}
              {area.doneAt ? `, ${fmtTime(area.doneAt, tr, locale)}` : ""}
            </span>
          )}
        </div>

        {/* Offene Punkte stehen oben, jeder mit seinem „Erledigt". */}
        {openIssues.length > 0 && (
          <ul className="mt-5 flex flex-col gap-2">
            {openIssues.map((i) => (
              <li key={i.id} className={`area-issue flex items-center gap-3 rounded-[22px] p-3 ${fresh.has(i.id) ? "area-fresh" : ""}`}>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ backgroundColor: RED_TINT, color: RED }}>
                  <Ico size={19}>{WARN}</Ico>
                </span>
                <p className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold leading-snug">{i.text}</span>
                  <span className="block text-[14.5px] font-medium text-soft">
                    {first(i.by)}, {fmtTime(i.at, tr, locale)}
                    {i.reopenReason ? tr("area.reopenedReason", { reason: i.reopenReason }) : ""}
                  </span>
                </p>
                {canWork && (
                  <button
                    type="button"
                    onClick={() => go({ k: "resolve", issueId: i.id })}
                    className="press shrink-0 rounded-full px-3.5 py-2 text-[14.5px] font-semibold"
                    style={{ backgroundColor: LIVE_TINT, color: "var(--color-live)" }}
                  >
                    {tr("task.done")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {/* Fotos: ruhiges Raster, Antippen öffnet groß. */}
        <section className="mt-6" aria-label={tr("area.photos")}>
          <h3 className="text-[18px] font-bold tracking-tight">{tr("area.photos")}</h3>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {photos.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => go({ k: "photo", index: idx })}
                className={`press relative ${fresh.has(p.id) ? "area-fresh" : ""}`}
                aria-label={tr("area.openPhoto", { kind: photoWord(tr, p.kind), name: p.by || tr("area.unknown") })}
              >
                <Shot src={p.url} icon={area.icon} className="aspect-square w-full rounded-[18px]" />
                {p.kind !== "kontrolle" && (
                  <span className="absolute bottom-1.5 left-1.5 grid h-6 w-6 place-items-center rounded-full text-white" style={{ backgroundColor: p.kind === "schaden" ? RED : p.kind === "nachweis" ? "var(--color-live)" : "#0a132a" }} aria-hidden>
                    {p.kind === "nachweis" ? (
                      <Ico size={12} sw={3.2}>
                        <path d="M4 12.5l5 5L20 6.5" />
                      </Ico>
                    ) : p.kind === "schaden" ? (
                      <Ico size={12} sw={2.6}>
                        <path d="M12 7v6M12 17h.01" />
                      </Ico>
                    ) : (
                      <Ico size={12} sw={2.6}>
                        <path d="M5 12l5 5 9-10" />
                      </Ico>
                    )}
                  </span>
                )}
              </button>
            ))}
            {canWork && (
              <button
                type="button"
                onClick={() => quickRef.current?.click()}
                disabled={busy}
                className="area-add press grid aspect-square w-full place-items-center rounded-[18px] text-soft disabled:opacity-50"
                aria-label={tr("area.takePhoto")}
              >
                <span className="flex flex-col items-center gap-1.5">
                  <Ico size={24} sw={1.9}>
                    {CAMERA}
                  </Ico>
                  <span className="text-[14px] font-semibold">{busy ? tr("area.loading") : tr("area.photo")}</span>
                </span>
              </button>
            )}
          </div>
          {!photos.length && !canWork && <p className="mt-2 text-[15px] font-medium text-soft">{tr("area.noPhotos")}</p>}
        </section>

        {/* Notizen zu diesem Bereich. */}
        <section className="mt-6" aria-label={tr("area.notes")}>
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[18px] font-bold tracking-tight">{tr("area.notes")}</h3>
            {canWork && (
              <button
                type="button"
                onClick={() => {
                  setNoteKind("hinweis");
                  setText("");
                  setPhoto(undefined);
                  setEditId(null);
                  go({ k: "note" });
                }}
                className="area-round press inline-flex h-9 items-center gap-1.5 rounded-full pl-3 pr-3.5 text-[14.5px] font-semibold"
              >
                <Ico size={15} sw={2.4}>
                  <path d="M12 5v14M5 12h14" />
                </Ico>
                {tr("area.note")}
              </button>
            )}
          </div>
          {notes.length ? (
            <ul className="mt-3 flex flex-col gap-2">
              {[...notes].reverse().map((n) => {
                const k = kindOf(n.kind);
                const editable = n.byEmail === me && Date.now() - Date.parse(n.at) < 15 * 60_000;
                return (
                  <li key={n.id} className={`area-note flex gap-3 rounded-[22px] p-3 ${fresh.has(n.id) ? "area-fresh" : ""}`}>
                    <span className={`tg tg-${k.tone} mt-0.5 inline-flex h-7 shrink-0 items-center rounded-full px-2.5 text-[14px] font-semibold`}>
                      {kindWord(tr, n.kind)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[16px] font-medium leading-snug">{n.text}</p>
                      <p className="mt-0.5 text-[14.5px] font-medium text-soft">
                        {first(n.by)}, {fmtTime(n.at, tr, locale)}
                        {n.editedAt ? tr("area.edited") : ""}
                        {n.offline ? tr("area.offlineTaken") : ""}
                      </p>
                    </div>
                    {n.photoUrl && <Shot src={n.photoUrl} icon={area.icon} className="h-12 w-12 shrink-0 rounded-[14px]" />}
                    {editable && (
                      <button
                        type="button"
                        aria-label={tr("area.editNote")}
                        onClick={() => {
                          setEditId(n.id);
                          setText(n.text);
                          setNoteKind(n.kind);
                          go({ k: "note" });
                        }}
                        className="area-round press grid h-9 w-9 shrink-0 place-items-center rounded-full"
                      >
                        <Ico size={15}>
                          <path d="M4 20h4L19 9l-4-4L4 16v4Z" />
                        </Ico>
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 text-[15px] font-medium text-soft">{tr("area.noNotes", { area: area.label })}</p>
          )}
        </section>

        <AreaHistory task={task} area={area} issues={issues} isLead={isLead} onReopen={(id) => { setText(""); go({ k: "reopen", issueId: id }); }} />
      </div>
    );
  }

  // ── Die eine Aktion unten (bleibt über der Tastatur sichtbar) ──
  let action: ReactNode = null;
  if (canWork) {
    if (view.k === "main") {
      if (openIssues.length > 0) {
        action = (
          <button type="button" onClick={() => go({ k: "resolve", issueId: openIssues[0].id })} className="area-main press">
            {openIssues.length === 1 ? tr("area.issueDone") : tr("area.nextIssue")}
          </button>
        );
      } else if (!area.done) {
        action = (
          <button type="button" onClick={() => go({ k: "resolve" })} className="area-main press">
            {tr("area.areaDone")}
          </button>
        );
      } else {
        action = (
          <button type="button" onClick={() => void reopenArea()} disabled={busy} className="area-ghost press">
            {tr("area.reopenArea")}
          </button>
        );
      }
    } else if (view.k === "resolve") {
      action = (
        <button type="button" disabled={busy || success} onClick={() => void confirmDone(view.issueId)} className="area-main press">
          {busy ? tr("area.saving") : success ? tr("task.done") : photo ? tr("area.confirmWithPhoto") : tr("area.confirmNoPhoto")}
        </button>
      );
    } else if (view.k === "note") {
      action = (
        <button type="button" disabled={busy || !text.trim()} onClick={() => void saveNote()} className="area-main press">
          {busy ? tr("area.saving") : editId ? tr("area.saveChange") : noteKind === "hinweis" ? tr("area.saveNote") : isLead ? tr("area.saveNotifyWorker") : tr("area.saveNotifyAdmin")}
        </button>
      );
    } else if (view.k === "reopen") {
      action = (
        <button type="button" disabled={busy || !text.trim()} onClick={() => void reopenIssue(view.issueId)} className="area-main press">
          {busy ? tr("area.saving") : tr("area.reopen")}
        </button>
      );
    }
  }

  return (
    <Sheet open={open} onClose={onClose} label={tr("area.label", { area: area.label })} title={area.label}>
      <div className="area-sheet">
        {content}
        {msg && <p className="area-fresh mt-4 text-[15px] font-medium text-soft">{msg}</p>}
        {action && <div className="area-dock">{action}</div>}
      </div>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void pick(e)} />
      <input ref={quickRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void pick(e, (u) => void quickPhoto(u))} />
    </Sheet>
  );
}

/** Verlauf dieses Bereichs: wer wann was getan hat, aus den Daten. */
function AreaHistory({
  task,
  area,
  issues,
  isLead,
  onReopen,
}: {
  task: Task;
  area: TaskArea;
  issues: TaskIssue[];
  isLead: boolean;
  onReopen: (issueId: string) => void;
}) {
  const { t: tr, locale } = useT();
  type Step = { at: string; text: string; color: string; issueId?: string };
  const steps: Step[] = [
    ...issues.map((i) => ({ at: i.at, text: tr("task.reports", { name: first(i.by), text: i.text }), color: RED })),
    ...issues
      .filter((i) => i.resolvedAt)
      .map((i) => ({
        at: i.resolvedAt as string,
        text: `${tr("task.issueResolvedBy", { name: i.resolvedBy ? first(i.resolvedBy) : tr("area.someone"), text: i.text })}${i.resolvedPhotoUrl ? tr("task.withPhoto") : ""}`,
        color: "var(--color-live)",
        issueId: i.id,
      })),
    ...issues.filter((i) => i.reopenedAt).map((i) => ({ at: i.reopenedAt as string, text: tr("area.reopenedItem", { text: i.text }), color: RED })),
    // Nachweis-Fotos einer Meldung stehen schon bei „… erledigt, mit Foto".
    ...(area.photos || [])
      .filter((p) => !issues.some((i) => i.resolvedPhotoUrl === p.url) && !(p.kind === "nachweis" && p.at === area.doneAt))
      .map((p) => ({ at: p.at, text: tr("area.photoBy", { kind: photoWord(tr, p.kind), name: first(p.by) }), color: "var(--color-soft)" })),
    ...(area.notes || []).map((n) => ({ at: n.at, text: tr("area.kindBy", { kind: kindWord(tr, n.kind), name: first(n.by) }), color: `var(--tg-ic-${kindOf(n.kind).tone})` })),
    ...(area.done && area.doneAt
      ? [{ at: area.doneAt, text: `${area.doneBy ? tr("task.areaDoneBy", { area: area.label, name: first(area.doneBy) }) : tr("task.areaDone", { area: area.label })}${(area.photos || []).some((p) => p.kind === "nachweis" && p.at === area.doneAt) ? tr("task.withPhoto") : ""}`, color: "var(--color-ink)" }]
      : []),
  ]
    .filter((s) => s.at)
    .sort((a, b) => b.at.localeCompare(a.at));
  if (!steps.length) return null;
  return (
    <section className="mt-6" aria-label={tr("task.history")}>
      <h3 className="text-[18px] font-bold tracking-tight">{tr("task.history")}</h3>
      <ol className="mt-3 flex flex-col gap-3">
        {steps.slice(0, 12).map((s, idx) => (
          <li key={idx} className="flex items-start gap-3">
            <span className="mt-[7px] block h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
            <p className="min-w-0 flex-1">
              <span className="block text-[15.5px] font-semibold leading-snug">{s.text}</span>
              <span className="block text-[14px] font-medium tabular-nums text-soft">{fmtTime(s.at, tr, locale)}</span>
            </p>
            {isLead && s.issueId && issues.find((i) => i.id === s.issueId)?.resolvedAt && (
              <button type="button" onClick={() => onReopen(s.issueId!)} className="area-round press shrink-0 rounded-full px-3 py-1.5 text-[14px] font-semibold">
                {tr("area.reopen")}
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
