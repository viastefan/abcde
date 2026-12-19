"use client";

/**
 * Notizen (Master-Prompt „Notiz schreiben", 13.12.2026) — Oberfläche.
 *
 *  <NoteComposer />              Schreib-Sheet-Inhalt: Text (Auto-Fokus),
 *                                Art als Chips, Bezug (vorbelegt, änderbar),
 *                                Foto. Offline → Warteschlange mit
 *                                Original-Zeit, Sync beim Verbinden.
 *  <NotesList />                 Übersicht mit Filtern (Objekt, Art, offene
 *                                Schäden, Suche) — Bearbeiten 15 Min.,
 *                                Admin: behoben / ausblenden.
 *  <HandoverNotes site="…" />    Übergaben vom letzten Einsatz am Objekt.
 *
 * Einstiege: Plus-Menü (allgemein), laufende Schicht (ref schicht),
 * Objekt-Akte (ref objekt, siteId), Checkliste (ref aufgabe/bereich),
 * KI-Feld (Werkzeug schifta_note_create) — alle über /api/notes.
 */
import { VIDEO_MAX, VIDEO_TOO_BIG, uploadVideo } from "@/lib/video-upload";
import { useCallback, useEffect, useRef, useState } from "react";
import ObjectIcon from "./ObjectIcon";

export type NoteKind = "hinweis" | "schaden" | "uebergabe" | "frage" | "besonderheit";
export type NoteRefInput = {
  type: "schicht" | "objekt" | "aufgabe" | "bereich" | "allgemein";
  id?: string;
  area?: string;
  siteId?: string;
  siteName?: string;
  label?: string;
};
type Note = {
  id: string;
  authorName: string;
  authorEmail: string;
  text: string;
  kind: NoteKind;
  ref: NoteRefInput;
  photoUrl?: string;
  video?: { id: string };
  topic?: string;
  createdAt: string;
  writtenAt?: string;
  editedAt?: string;
  hiddenAt?: string;
  viaAi?: boolean;
  canEdit?: boolean;
  damage?: { status: "offen" | "behoben"; resolvedByName?: string; resolveNote?: string; resolvedAt?: string };
  handover?: { readBy: { email: string; name: string }[] };
};

export const NOTES_EVENT = "schifta:notes-changed";
const QUEUE_KEY = "schifta:note-queue";

const KINDS: { id: NoteKind; label: string; tint: string }[] = [
  { id: "hinweis", label: "Hinweis", tint: "bg-fill" },
  { id: "schaden", label: "Schaden", tint: "bg-danger/12" },
  { id: "uebergabe", label: "Übergabe", tint: "bg-primary-faint" },
  { id: "frage", label: "Frage", tint: "bg-secondary-soft/60" },
  { id: "besonderheit", label: "Besonderes", tint: "bg-secondary-soft/60" },
];
const TOPICS: { id: string; label: string }[] = [
  { id: "verschmutzung", label: "Verschmutzung" },
  { id: "schaden", label: "Schaden" },
  { id: "gefahr", label: "Gefahr" },
  { id: "fund", label: "Fund" },
  { id: "sonstiges", label: "Sonstiges" },
];
const kindOf = (k: NoteKind) => KINDS.find((x) => x.id === k) || KINDS[0];

function when(iso: string) {
  const d = new Date(iso);
  return `${d.toLocaleDateString("de-DE", { day: "numeric", month: "short" })}, ${d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr`;
}

/** Foto verkleinern (längste Seite 1600 px, JPEG) — bleibt unter dem 4-MB-Limit. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

type Queued = { body: Record<string, unknown>; writtenAt: string };
function readQueue(): Queued[] {
  try {
    return JSON.parse(window.localStorage.getItem(QUEUE_KEY) || "[]");
  } catch {
    return [];
  }
}
function writeQueue(q: Queued[]) {
  try {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-30)));
  } catch {
    /* voll */
  }
}
/** Offline geschriebene Notizen nachsenden — mit Original-Zeitpunkt. */
export async function flushNoteQueue(): Promise<number> {
  const q = readQueue();
  if (!q.length || !navigator.onLine) return 0;
  const rest: Queued[] = [];
  let sent = 0;
  for (const item of q) {
    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...item.body, writtenAt: item.writtenAt }),
    }).catch(() => null);
    if (res?.ok) sent += 1;
    else if (!res) rest.push(item);
  }
  writeQueue(rest);
  if (sent) window.dispatchEvent(new Event(NOTES_EVENT));
  return sent;
}

export function NoteComposer({
  preset,
  startKind,
  sites: sitesProp,
  onSaved,
}: {
  /** Bezug aus dem Einstieg (Schicht, Objekt, Aufgabe …) — änderbar. */
  preset?: NoteRefInput;
  /** Mit welcher Art das Fenster startet (z. B. „besonderheit“ aus der laufenden Schicht). */
  startKind?: NoteKind;
  sites?: { id: string; name: string }[];
  onSaved?: () => void;
}) {
  const [text, setText] = useState("");
  const [kind, setKind] = useState<NoteKind>(startKind || "hinweis");
  const [sites, setSites] = useState(sitesProp || []);
  const [ref, setRef] = useState<NoteRefInput>(preset || { type: "allgemein" });
  const [photo, setPhoto] = useState<string | null>(null);
  const [topic, setTopic] = useState("verschmutzung");
  const [video, setVideo] = useState<File | null>(null);
  const [pct, setPct] = useState(0);
  const videoRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    areaRef.current?.focus();
    if (!sitesProp) {
      fetch("/api/notes?kind=none", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d?.sites && setSites(d.sites))
        .catch(() => undefined);
    }
    void flushNoteQueue();
    const on = () => void flushNoteQueue();
    window.addEventListener("online", on);
    return () => window.removeEventListener("online", on);
  }, [sitesProp]);

  const options: { key: string; label: string; ref: NoteRefInput }[] = [
    ...(preset && preset.type !== "allgemein" && preset.type !== "objekt"
      ? [{ key: "preset", label: preset.label || preset.siteName || "Dieser Einsatz", ref: preset }]
      : []),
    { key: "allg", label: "Allgemein", ref: { type: "allgemein" } },
    ...sites.map((s) => ({ key: s.id, label: s.name, ref: { type: "objekt" as const, siteId: s.id, siteName: s.name } })),
  ];
  const currentKey = ref.type === "objekt" ? ref.siteId || "allg" : ref.type === "allgemein" ? "allg" : "preset";
  const current = options.find((o) => o.key === currentKey) || options[0];
  const needsSite = (kind === "schaden" || kind === "uebergabe") && !ref.siteName;

  async function save() {
    if (!text.trim() || busy) return;
    if (needsSite) {
      setMsg(kind === "schaden" ? "Zu welchem Objekt gehört der Schaden?" : "Für welches Objekt ist die Übergabe?");
      return;
    }
    setBusy(true);
    setMsg("");
    let videoId: string | undefined;
    if (video) {
      if (!navigator.onLine) { setBusy(false); setMsg("Ohne Netz kann das Video nicht gesendet werden. Schreibe es als Text oder versuche es gleich noch einmal."); return; }
      const up = await uploadVideo(video, "note", setPct);
      if (!up.id) { setBusy(false); setMsg(up.error || "Das Video ist nicht angekommen."); return; }
      videoId = up.id;
    }
    const body = { text, kind, ref, photo: photo || undefined, topic: kind === "besonderheit" ? topic : undefined, videoId };
    const writtenAt = new Date().toISOString();
    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    setBusy(false);
    if (!res) {
      // Offline: in die Warteschlange, mit Original-Zeitpunkt.
      writeQueue([...readQueue(), { body, writtenAt }]);
      setText("");
      setPhoto(null);
      setMsg("Gespeichert — wird gesendet, sobald du wieder Netz hast.");
      return;
    }
    const d = await res.json().catch(() => null);
    if (!res.ok) {
      setMsg(d?.error || "Das hat nicht geklappt.");
      return;
    }
    setText("");
    setPhoto(null);
    setVideo(null);
    setMsg(kind === "besonderheit" ? "Gemeldet — die Leitung ist informiert und es steht in deiner Schicht." : kind === "schaden" ? "Schaden gemeldet — der Admin ist informiert." : kind === "uebergabe" ? "Übergabe steht für den nächsten Einsatz bereit." : "Notiz gespeichert.");
    window.dispatchEvent(new Event(NOTES_EVENT));
    onSaved?.();
  }

  return (
    <div className="flex flex-col gap-3">
      <textarea
        ref={areaRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        maxLength={2000}
        placeholder={kind === "besonderheit" ? "Was ist dir aufgefallen? Zum Beispiel: Kot auf dem Boden im Flur" : kind === "schaden" ? "Was ist kaputt?" : kind === "uebergabe" ? "Was muss die nächste Schicht wissen?" : "Was willst du festhalten?"}
        aria-label="Notiz"
        className="sheet-tile w-full resize-none rounded-[18px] px-4 py-3 text-base font-medium outline-none placeholder:text-faint"
      />
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Art">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            role="radio"
            aria-checked={kind === k.id}
            onClick={() => setKind(k.id)}
            className={`h-10 rounded-full px-4 text-[14.5px] font-bold transition active:scale-[.97] ${kind === k.id ? "bg-ink text-paper" : `${k.tint} text-ink`}`}
          >
            {k.label}
          </button>
        ))}
      </div>
      {kind === "besonderheit" && (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Worum geht es">
          {TOPICS.map((t) => (
            <button key={t.id} type="button" role="radio" aria-checked={topic === t.id} onClick={() => setTopic(t.id)} className={`h-9 rounded-full px-3.5 text-[14px] font-semibold transition active:scale-[.97] ${topic === t.id ? "bg-ink text-paper" : "bg-fill text-ink"}`}>{t.label}</button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        <select
          value={current.key}
          onChange={(e) => {
            const o = options.find((x) => x.key === e.target.value);
            if (o) setRef(o.ref);
          }}
          aria-label="Bezug"
          className={`sheet-tile h-11 min-w-0 flex-1 rounded-full px-4 text-[15px] font-bold outline-none ${needsSite ? "ring-2 ring-danger/50" : ""}`}
        >
          {options.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label={photo ? "Foto ersetzen" : "Foto hinzufügen"}
          className="sheet-tile grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full"
        >
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" className="h-full w-full object-cover" />
          ) : (
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
          )}
        </button>
        <button
          type="button"
          onClick={() => videoRef.current?.click()}
          aria-label={video ? "Video ersetzen" : "Video aufnehmen"}
          className={`sheet-tile grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full ${video ? "ring-2 ring-ink" : ""}`}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="6.5" width="12.5" height="11" rx="2.5" /><path d="m15.5 10.5 5-2.5v8l-5-2.5" /></svg>
        </button>
        <input ref={videoRef} type="file" accept="video/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f && f.size > VIDEO_MAX) setMsg(VIDEO_TOO_BIG); else if (f) { setMsg(""); setVideo(f); } e.target.value = ""; }} />
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) setPhoto(await shrink(f).catch(() => null));
            e.target.value = "";
          }}
        />
      </div>
      <button
        type="button"
        onClick={() => void save()}
        disabled={busy || !text.trim()}
        className="h-11 self-start rounded-full bg-ink px-6 text-[15px] font-bold text-paper transition hover:opacity-90 active:scale-[.97] disabled:opacity-40"
      >
        {busy ? (video && pct < 1 ? `Video wird gesendet ${Math.round(pct * 100)} %` : "Speichert …") : kind === "besonderheit" ? "Melden" : kind === "schaden" ? "Schaden melden" : "Speichern"}
      </button>
      {video && <p className="text-[14px] font-semibold text-soft">Video bereit: {video.name || "Video"} ({Math.max(1, Math.round(video.size / 1024 / 1024))} MB) · <button type="button" className="underline" onClick={() => setVideo(null)}>entfernen</button></p>}
      {msg && <p className="text-[14.5px] font-semibold leading-snug">{msg}</p>}
    </div>
  );
}

export function NotesList({ siteId, shiftId, taskId, limit = 30 }: { siteId?: string; shiftId?: string; taskId?: string; limit?: number }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [sites, setSites] = useState<{ id: string; name: string }[]>([]);
  const [filter, setFilter] = useState<"alle" | "offen" | NoteKind>("alle");
  const [site, setSite] = useState(siteId || "");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<{ id: string; text: string } | null>(null);
  const [msg, setMsg] = useState("");
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const p = new URLSearchParams();
    if (site) p.set("siteId", site);
    if (shiftId) p.set("shift", shiftId);
    if (taskId) p.set("task", taskId);
    if (filter === "offen") p.set("open", "1");
    else if (filter !== "alle") p.set("kind", filter);
    if (q.trim()) p.set("q", q.trim());
    const res = await fetch(`/api/notes?${p}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const d = await res.json();
    setNotes(d.notes || []);
    setLoaded(true);
    setIsAdmin(Boolean(d.isAdmin));
    if (d.sites) setSites(d.sites);
  }, [site, shiftId, taskId, filter, q]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), q ? 250 : 0);
    return () => window.clearTimeout(t);
  }, [load, q]);
  useEffect(() => {
    const on = () => void load();
    window.addEventListener(NOTES_EVENT, on);
    return () => window.removeEventListener(NOTES_EVENT, on);
  }, [load]);

  async function patch(body: Record<string, unknown>) {
    setMsg("");
    const res = await fetch("/api/notes", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = res ? await res.json().catch(() => null) : null;
    if (!res?.ok) setMsg(d?.error || "Das hat nicht geklappt.");
    setEdit(null);
    void load();
  }

  const chip = (on: boolean) => `h-10 shrink-0 rounded-full px-4 text-[14.5px] font-bold transition ${on ? "bg-ink text-paper" : "bg-fill text-ink"}`;

  return (
    <div className="flex flex-col gap-3">
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" data-hscroll>
        <button type="button" className={chip(filter === "alle")} onClick={() => setFilter("alle")}>Alle</button>
        <button type="button" className={chip(filter === "offen")} onClick={() => setFilter("offen")}>Offene Schäden</button>
        {KINDS.map((k) => (
          <button key={k.id} type="button" className={chip(filter === k.id)} onClick={() => setFilter(k.id)}>{k.label}</button>
        ))}
      </div>
      <div className="flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Suchen" aria-label="Notizen durchsuchen" className="h-11 min-w-0 flex-1 rounded-full bg-fill px-4 text-[15px] font-medium outline-none placeholder:text-faint" />
        {!siteId && sites.length > 0 && (
          <select value={site} onChange={(e) => setSite(e.target.value)} aria-label="Objekt" className="h-11 max-w-[45%] rounded-full bg-fill px-3 text-[14.5px] font-bold outline-none">
            <option value="">Alle Objekte</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        )}
      </div>
      {loaded && notes.length === 0 && <p className="py-3 text-[15px] font-semibold text-soft">Noch keine Notizen.</p>}
      <ul className="flex flex-col gap-2">
        {notes.slice(0, limit).map((n) => {
          const k = kindOf(n.kind);
          return (
            <li key={n.id} className={`rounded-2xl px-4 py-3 ${n.damage?.status === "behoben" ? "bg-fill" : k.tint} ${n.hiddenAt ? "opacity-50" : ""}`}>
              <div className="flex items-start gap-3">
                {n.ref.siteName ? <ObjectIcon name={n.ref.siteName} size={34} className="shrink-0" /> : null}
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] font-bold">
                    <span>{k.label}</span>
                    {n.ref.siteName && <span className="truncate">{n.ref.siteName}</span>}
                    {n.damage && (
                      <span className={`rounded-full px-2 py-0.5 text-[14px] font-bold ${n.damage.status === "offen" ? "bg-danger text-white" : "bg-live/15 text-live"}`}>
                        {n.damage.status === "offen" ? "Offen" : "Behoben"}
                      </span>
                    )}
                  </p>
                  {edit?.id === n.id ? (
                    <textarea value={edit.text} onChange={(e) => setEdit({ id: n.id, text: e.target.value })} rows={3} className="mt-1.5 w-full resize-none rounded-xl bg-white px-3 py-2 text-[15px] font-medium outline-none dark:bg-paper" />
                  ) : (
                    <p className="mt-1 whitespace-pre-wrap text-[15px] font-medium leading-snug">{n.text}</p>
                  )}
                  {n.photoUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={n.photoUrl} alt="Foto zur Notiz" className="mt-2 max-h-48 rounded-xl object-cover" />
                  )}
                  {n.video && <video controls playsInline preload="metadata" src={`/api/devices/video?id=${encodeURIComponent(n.video.id)}`} aria-label="Video zur Notiz" className="mt-2 max-h-72 w-full rounded-xl bg-black object-contain" />}
                  {n.damage?.status === "behoben" && n.damage.resolveNote && (
                    <p className="mt-1.5 text-[14.5px] font-semibold leading-snug">Behoben: {n.damage.resolveNote}</p>
                  )}
                  <p className="mt-1.5 text-[14px] font-semibold text-soft">
                    {n.authorName.split(" ")[0]}{n.viaAi ? " per KI" : ""} · {when(n.writtenAt || n.createdAt)}
                    {n.editedAt ? " · bearbeitet" : ""}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2 empty:hidden">
                    {edit?.id === n.id ? (
                      <button type="button" onClick={() => void patch({ action: "edit", id: n.id, text: edit.text })} className="h-9 rounded-full bg-ink px-4 text-[14px] font-bold text-paper">Speichern</button>
                    ) : (
                      n.canEdit && (
                        <>
                          <button type="button" onClick={() => setEdit({ id: n.id, text: n.text })} className="h-9 rounded-full bg-white/70 px-3.5 text-[14px] font-bold dark:bg-paper/40">Bearbeiten</button>
                          <button type="button" onClick={() => void patch({ action: "delete", id: n.id })} className="h-9 rounded-full bg-white/70 px-3.5 text-[14px] font-bold text-danger dark:bg-paper/40">Löschen</button>
                        </>
                      )
                    )}
                    {isAdmin && n.damage?.status === "offen" && (
                      <button type="button" onClick={() => void patch({ action: "resolve", id: n.id })} className="h-9 rounded-full bg-ink px-4 text-[14px] font-bold text-paper">Behoben</button>
                    )}
                    {isAdmin && !n.canEdit && (
                      <button type="button" onClick={() => void patch({ action: "hide", id: n.id, undo: Boolean(n.hiddenAt) })} className="h-9 rounded-full bg-white/70 px-3.5 text-[14px] font-bold dark:bg-paper/40">
                        {n.hiddenAt ? "Einblenden" : "Ausblenden"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {msg && <p className="text-[14.5px] font-semibold text-danger">{msg}</p>}
    </div>
  );
}

/** Übergaben vom letzten Einsatz am Objekt — oben in der Schicht, bis gelesen. */
export function HandoverNotes({ site }: { site: string }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const load = useCallback(async () => {
    if (!site) return;
    const res = await fetch(`/api/notes?handover=${encodeURIComponent(site)}`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setNotes((await res.json()).notes || []);
  }, [site]);
  useEffect(() => {
    void load();
  }, [load]);
  if (!notes.length) return null;
  return (
    <section className="mt-4 flex flex-col gap-2" aria-label="Übergabe vom letzten Einsatz">
      {notes.map((n) => (
        <div key={n.id} className="rounded-2xl bg-primary-faint px-4 py-3">
          <p className="text-[15px] font-bold">Übergabe vom letzten Einsatz</p>
          <p className="mt-1 whitespace-pre-wrap text-[15px] font-medium leading-snug">{n.text}</p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[14px] font-semibold text-soft">{n.authorName.split(" ")[0]} · {when(n.createdAt)}</span>
            <button
              type="button"
              onClick={async () => {
                await fetch("/api/notes", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "read", id: n.id }) }).catch(() => null);
                void load();
              }}
              className="h-9 rounded-full bg-ink px-4 text-[14px] font-bold text-paper"
            >
              Gelesen
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
