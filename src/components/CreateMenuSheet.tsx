"use client";

/**
 * Plus-Menü (Stefan, 12.12.2026, 11:15 Uhr; ERWEITERT 14:14 Uhr):
 * Das PLUS im Header und in der Sidebar öffnet dieses Sheet — für
 * ALLE Rollen (nicht mehr nur Admins):
 *
 * 1. DEINE SCHICHT: Die aktuell anstehenden Schichten des Nutzers
 *    stehen oben und lassen sich DIREKT von hier starten (ein Tipp;
 *    Start läuft exakt wie in der Uhr-Ansicht: POST /api/shifts mit
 *    dem Objekt als Label und der Standort-Regel NUR zum Start —
 *    getGeoForStart). Läuft schon eine Schicht, führt der Eintrag
 *    zur Uhr-Ansicht.
 * 2. SCHREIBEN: „Notiz schreiben" (persönliche Notiz, /api/notes —
 *    gespeichert, unten wieder sichtbar, löschbar) und „Nachricht
 *    ans Team" (echter Team-Chat, /api/chat; Admins zusätzlich als
 *    Rundnachricht an alle).
 * 3. NEU ERSTELLEN (nur Admins): Projekt, Aufgabe, Schicht planen,
 *    Einladung — wie bisher über „schifta:create" an die AppShell.
 *
 * Öffnen per window-Event „schifta:create-menu".
 */
import { useCallback, useEffect, useState } from "react";
import type { ScheduleEntry, Shift, UserNote } from "@/lib/types";
import { naechsteMotivation } from "@/lib/motivation";
import { getGeoForStart } from "./Clock";
import Sheet from "./Sheet";
import AiControl from "./AiControl";
import ObjectIcon from "./ObjectIcon";

export const CREATE_MENU_EVENT = "schifta:create-menu";
export const CREATE_EVENT = "schifta:create";
export const SHIFTS_CHANGED_EVENT = "schifta:shifts-changed";
export const GO_TIMESHEET_EVENT = "schifta:go-timesheet";
export type CreateKind = "project" | "task" | "shift" | "invite";

const ROWS: { kind: CreateKind; label: string; hint: string; icon: React.ReactNode }[] = [
  {
    kind: "project",
    label: "Neues Projekt",
    hint: "Mit Objekt in einem Schritt",
    icon: (
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 21h18M5 21V8l7-5 7 5v13" />
        <path d="M9.5 21v-6h5v6" />
      </svg>
    ),
  },
  {
    kind: "task",
    label: "Neue Aufgabe",
    hint: "Erstellen und zuweisen",
    icon: (
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="5" y="4" width="14" height="17" rx="2.5" />
        <path d="M9 4.5V3h6v1.5M9 13l2 2 4-4.5" />
      </svg>
    ),
  },
  {
    kind: "shift",
    label: "Schicht planen",
    hint: "Einsatz eintragen",
    icon: (
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="3.5" y="5" width="17" height="16" rx="2.5" />
        <path d="M3.5 10h17M8 3v4M16 3v4M12 13v3.5l2.5 1.5" />
      </svg>
    ),
  },
  {
    kind: "invite",
    label: "Einladen",
    hint: "Per E-Mail ins Team",
    icon: (
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="10" cy="8" r="3.5" />
        <path d="M4 20c.6-3.2 3-5 6-5 1.5 0 2.9.5 3.9 1.4M18.5 8v6M15.5 11h6" />
      </svg>
    ),
  },
];

function todayStr(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function nowHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function dayLabel(date: string): string {
  const today = todayStr();
  const tomorrow = todayStr(new Date(Date.now() + 24 * 3600 * 1000));
  if (date === today) return "Heute";
  if (date === tomorrow) return "Morgen";
  return new Date(`${date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
}
function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

type Person = { name: string; email: string };
type View = "menu" | "note" | "message" | "ki";

const inputCls =
  "sheet-tile w-full rounded-[18px] px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70";

export default function CreateMenuSheet() {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("menu");
  const [isAdmin, setIsAdmin] = useState(false);
  const [entries, setEntries] = useState<ScheduleEntry[]>([]);
  const [activeShift, setActiveShift] = useState<Shift | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [notes, setNotes] = useState<UserNote[]>([]);
  const [startBusy, setStartBusy] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [noteBusy, setNoteBusy] = useState(false);
  const [msgTo, setMsgTo] = useState("");
  const [msgText, setMsgText] = useState("");
  const [msgBusy, setMsgBusy] = useState(false);
  const [feedback, setFeedback] = useState("");

  const load = useCallback(async () => {
    const [g, s, sh, c, n] = await Promise.all([
      fetch("/api/greeting", { cache: "no-store" }).catch(() => null),
      fetch("/api/schedule", { cache: "no-store" }).catch(() => null),
      fetch("/api/shifts", { cache: "no-store" }).catch(() => null),
      fetch("/api/chat", { cache: "no-store" }).catch(() => null),
      fetch("/api/notes", { cache: "no-store" }).catch(() => null),
    ]);
    if (g?.ok) {
      const d = await g.json().catch(() => null);
      setIsAdmin(Boolean(d?.isAdmin));
    }
    if (s?.ok) {
      const d = await s.json().catch(() => null);
      setEntries((d?.entries || []) as ScheduleEntry[]);
    }
    if (sh?.ok) {
      const d = await sh.json().catch(() => null);
      const list = (d?.shifts || []) as Shift[];
      setActiveShift(list.find((x) => x.status === "running" || x.status === "paused") || null);
    }
    if (c?.ok) {
      const d = await c.json().catch(() => null);
      const convos = (d?.conversations || []) as { person: Person }[];
      setPeople(convos.map((x) => x.person));
    }
    if (n?.ok) {
      const d = await n.json().catch(() => null);
      setNotes((d?.notes || []) as UserNote[]);
    }
  }, []);

  useEffect(() => {
    const on = () => {
      setView("menu");
      setFeedback("");
      setOpen(true);
      void load();
    };
    window.addEventListener(CREATE_MENU_EVENT, on);
    return () => window.removeEventListener(CREATE_MENU_EVENT, on);
  }, [load]);

  function choose(kind: CreateKind) {
    setOpen(false);
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent<CreateKind>(CREATE_EVENT, { detail: kind }));
    }, 90);
  }

  // Schicht direkt aus dem Menü starten — derselbe Ablauf wie der
  // Start in der Uhr-Ansicht (Standort nur zum Start, Objekt als
  // Label, Motivations-Moment danach).
  async function startEntry(entry: ScheduleEntry) {
    if (startBusy || activeShift) return;
    setStartBusy(entry.id);
    setFeedback("");
    const geo = await getGeoForStart();
    const res = await fetch("/api/shifts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Keine Geräte-Zeit: Der Server setzt den Start-Zeitstempel
      // (Timer-Logik, 12.12.2026, 19:26 Uhr — wie in der Uhr-Ansicht).
      body: JSON.stringify({
        geo,
        label: entry.label || entry.title,
      }),
    }).catch(() => null);
    setStartBusy(null);
    if (res?.ok) {
      window.dispatchEvent(new Event(SHIFTS_CHANGED_EVENT));
      window.dispatchEvent(new CustomEvent("schifta:motivation", { detail: naechsteMotivation() }));
      setOpen(false);
    } else {
      const d = res ? await res.json().catch(() => null) : null;
      setFeedback((d as { error?: string } | null)?.error || "Start fehlgeschlagen — bitte in der Uhr-Ansicht versuchen.");
    }
  }

  async function saveNote() {
    if (!noteText.trim() || noteBusy) return;
    setNoteBusy(true);
    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: noteText }),
    }).catch(() => null);
    setNoteBusy(false);
    if (res?.ok) {
      const d = await res.json().catch(() => null);
      if (d?.note) setNotes((prev) => [d.note as UserNote, ...prev]);
      setNoteText("");
      setFeedback("Notiz gespeichert.");
    } else {
      setFeedback("Notiz konnte nicht gespeichert werden.");
    }
  }

  async function deleteNote(id: string) {
    const res = await fetch("/api/notes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", id }),
    }).catch(() => null);
    if (res?.ok) setNotes((prev) => prev.filter((n) => n.id !== id));
  }

  async function sendMessage() {
    if (!msgText.trim() || msgBusy) return;
    if (msgTo !== "broadcast" && !msgTo) {
      setFeedback("Bitte eine Person wählen.");
      return;
    }
    setMsgBusy(true);
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        msgTo === "broadcast" ? { broadcast: true, body: msgText } : { toEmail: msgTo, body: msgText },
      ),
    }).catch(() => null);
    setMsgBusy(false);
    if (res?.ok) {
      setMsgText("");
      window.dispatchEvent(new Event(SHIFTS_CHANGED_EVENT));
      setView("menu");
      setFeedback("Nachricht gesendet.");
    } else {
      const d = res ? await res.json().catch(() => null) : null;
      setFeedback((d as { error?: string } | null)?.error || "Senden fehlgeschlagen.");
    }
  }

  // Anstehende Schichten: heute (ab 15 Min. vor Start) + kommende
  // Tage, chronologisch, höchstens drei — der Rest steht im Plan.
  const upcoming = (() => {
    const today = todayStr();
    const now = nowHHMM();
    const grace = (() => {
      const [h, m] = now.split(":").map(Number);
      const t = h * 60 + m - 15;
      return `${String(Math.max(0, Math.floor(t / 60))).padStart(2, "0")}:${String(Math.max(0, t % 60)).padStart(2, "0")}`;
    })();
    return entries
      .filter((e) => e.date > today || (e.date === today && e.startTime >= grace))
      .sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`))
      .slice(0, 3);
  })();

  const head = (text: string) => (
    <div className="mb-5 flex items-center gap-3">
      <button
        type="button"
        onClick={() => { setFeedback(""); setView("menu"); }}
        aria-label="Zurück"
        className="sheet-x grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink transition active:scale-90"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      <h2 className="text-[21px] font-bold tracking-tight">{text}</h2>
    </div>
  );

  const tile = (onClick: () => void, icon: React.ReactNode, label: string, hint: string, wide = false) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      className={`sheet-tile flex min-w-0 rounded-[22px] text-left transition active:scale-[0.98] ${
        wide ? "col-span-2 items-center gap-3.5 px-4 py-3.5" : "flex-col items-start gap-3 p-4"
      }`}
    >
      <span className="sheet-icon grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15.5px] font-bold leading-tight tracking-tight">{label}</span>
        <span className={`mt-1 block text-[13px] font-medium leading-snug text-soft ${wide ? "truncate" : "line-clamp-2"}`}>{hint}</span>
      </span>
      {wide && (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-faint" aria-hidden>
          <path d="M9 5l7 7-7 7" />
        </svg>
      )}
    </button>
  );

  const ic = (d: string) => (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );

  const primaryBtn =
    "mt-3 w-full rounded-full bg-primary py-3.5 text-[15.5px] font-bold text-white transition active:scale-[0.99] disabled:opacity-50";

  return (
    <Sheet open={open} onClose={() => setOpen(false)} label="Neu" title={view === "ki" ? "Mit KI steuern" : view === "note" ? "Notiz" : view === "message" ? "Nachricht" : "Neu"}>
      <div className="pb-1">
        {view === "ki" ? (
          <>
            {head("Mit KI steuern")}
            <AiControl isAdmin={isAdmin} />
          </>
        ) : view === "note" ? (
          <>
            {head("Notiz schreiben")}
            <textarea
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              rows={4}
              placeholder="Was willst du festhalten?"
              className={`${inputCls} resize-none`}
              aria-label="Notiz"
            />
            <button type="button" onClick={() => void saveNote()} disabled={noteBusy || !noteText.trim()} className={primaryBtn}>
              {noteBusy ? "Speichert …" : "Notiz speichern"}
            </button>
            {feedback && <p className="mt-3 text-[13.5px] font-medium text-soft">{feedback}</p>}
            {notes.length > 0 && (
              <div className="mt-7">
                <h3 className="text-[17px] font-bold tracking-tight">Deine Notizen</h3>
                <ul className="mt-3 flex flex-col gap-2">
                  {notes.slice(0, 5).map((n) => (
                    <li key={n.id} className="sheet-tile flex items-start gap-3 rounded-[20px] px-4 py-3.5">
                      <span className="min-w-0 flex-1">
                        <span className="block whitespace-pre-wrap text-[15px] font-medium leading-snug">{n.text}</span>
                        <span className="mt-1 block text-[12.5px] font-medium text-faint">
                          {new Date(n.createdAt).toLocaleDateString("de-DE", { day: "numeric", month: "short" })},{" "}
                          {timeLabel(n.createdAt)} Uhr
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void deleteNote(n.id)}
                        aria-label="Notiz löschen"
                        className="shrink-0 rounded-full px-2.5 py-1 text-[13px] font-semibold text-danger transition active:scale-95"
                      >
                        Löschen
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : view === "message" ? (
          <>
            {head("Nachricht ans Team")}
            <select
              value={msgTo}
              onChange={(e) => setMsgTo(e.target.value)}
              className={`${inputCls} appearance-none`}
              aria-label="Empfänger wählen"
            >
              <option value="">Person wählen …</option>
              {isAdmin && <option value="broadcast">Ganzes Team</option>}
              {people.map((p) => (
                <option key={p.email} value={p.email}>
                  {p.name}
                </option>
              ))}
            </select>
            <textarea
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              rows={4}
              placeholder="Deine Nachricht …"
              className={`${inputCls} mt-2 resize-none`}
              aria-label="Nachricht"
            />
            <button type="button" onClick={() => void sendMessage()} disabled={msgBusy || !msgText.trim()} className={primaryBtn}>
              {msgBusy ? "Sendet …" : "Nachricht senden"}
            </button>
            {feedback && <p className="mt-3 text-[13.5px] font-medium text-soft">{feedback}</p>}
            {people.length === 0 && !isAdmin && (
              <p className="mt-3 text-[13.5px] font-medium text-soft">Noch keine Team-Mitglieder da.</p>
            )}
          </>
        ) : (
          <>
            <h2 className="text-[22px] font-bold tracking-tight">Deine Schicht</h2>
            {activeShift ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  window.setTimeout(() => window.dispatchEvent(new Event(GO_TIMESHEET_EVENT)), 90);
                }}
                className="sheet-tile mt-3 flex w-full items-center gap-3.5 rounded-[22px] p-3.5 text-left transition active:scale-[0.99]"
              >
                <ObjectIcon name={activeShift.label || "Schicht"} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-bold tracking-tight">{activeShift.label || "Schicht"}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-[13px] font-medium text-soft">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${activeShift.status === "paused" ? "bg-pause" : "bg-live"}`} aria-hidden />
                    {activeShift.status === "paused" ? "Pause" : "Läuft"} seit {timeLabel(activeShift.startAt)} Uhr
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-primary px-4 py-2 text-[13.5px] font-bold text-white">Öffnen</span>
              </button>
            ) : upcoming.length > 0 ? (
              <div className="mt-3 flex flex-col gap-2">
                {upcoming.map((e, i) => (
                  <div key={e.id} className="sheet-tile flex items-center gap-3.5 rounded-[22px] p-3.5">
                    <ObjectIcon name={e.label || e.title} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-bold tracking-tight">{e.label || e.title}</span>
                      <span className="mt-0.5 block truncate text-[13px] font-medium tabular-nums text-soft">
                        {dayLabel(e.date)}, {e.startTime}{e.endTime ? ` – ${e.endTime}` : ""} Uhr
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void startEntry(e)}
                      disabled={startBusy !== null}
                      className={`shrink-0 rounded-full px-4 py-2 text-[13.5px] font-bold transition active:scale-95 disabled:opacity-50 ${
                        i === 0 ? "bg-primary text-white" : "sheet-icon text-ink"
                      }`}
                    >
                      {startBusy === e.id ? "Startet …" : "Starten"}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="sheet-tile mt-3 rounded-[22px] px-4 py-4 text-[14.5px] font-medium leading-snug text-soft">
                Keine Schicht geplant. Neue Einsätze erscheinen hier von selbst.
              </p>
            )}
            {feedback && <p className="mt-3 text-[13.5px] font-medium text-danger">{feedback}</p>}

            <h2 className="mt-8 text-[22px] font-bold tracking-tight">Schreiben</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {tile(() => { setFeedback(""); setView("ki"); }, ic("M4 6h10M4 12h7M4 18h10M17 9l3 3-3 3"), "Mit KI steuern", "In einfachen Sätzen fragen und planen", true)}
              {tile(() => { setFeedback(""); setView("note"); }, ic("M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"), "Notiz", "Für dich festhalten")}
              {tile(() => { setFeedback(""); setView("message"); }, ic("M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1.1L3 20l1.1-5.3A8.5 8.5 0 1 1 21 11.5Z"), "Nachricht", "Direkt ans Team")}
            </div>

            {isAdmin && (
              <>
                <h2 className="mt-8 text-[22px] font-bold tracking-tight">Neu erstellen</h2>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {ROWS.map((r) => tile(() => choose(r.kind), r.icon, r.label, r.hint))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
