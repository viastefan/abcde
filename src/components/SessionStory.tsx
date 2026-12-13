"use client";

import { useRef, useState } from "react";
import type { Shift, StoryMoment } from "@/lib/types";

type Geo = { lat: number; lng: number; accuracy?: number };

function getGeo(): Promise<Geo | undefined> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(undefined);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) }),
      () => resolve(undefined),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 },
    );
  });
}

/** Foto clientseitig verkleinern (max. 1280 px, JPEG) — wie beim Rundgang. */
function downscale(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("canvas"));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = reject;
    img.src = url;
  });
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

/**
 * Momente einer Schicht (Neubau Stefan, 13.12.2026, 07:48 Uhr): keine
 * Linien-Zeitachse mehr, keine kleinen Zeilen. Jeder Moment ist eine
 * eigene ruhige Karte — mit Foto groß und die Uhrzeit als Glas-Kapsel
 * auf dem Bild, ohne Foto eine Zeile mit Uhrzeit-Kapsel und Notiz.
 * Der Standort steht nur als kleines Zeichen in der Kapsel.
 * Neuester Moment oben.
 */
export function StoryTimeline({
  moments,
  onRemove,
}: {
  moments?: StoryMoment[];
  /** Nur solange die Schicht läuft: Moment wieder entfernen. */
  onRemove?: (id: string) => void;
}) {
  const sorted = [...(moments || [])].sort((a, b) => b.at.localeCompare(a.at));
  if (sorted.length === 0) return null;
  const pin = (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-label="Standort erfasst" role="img">
      <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" />
    </svg>
  );
  return (
    <ul className="flex flex-col gap-3">
      {sorted.map((m) => {
        const remove = onRemove ? (
          <button
            type="button"
            onClick={() => onRemove(m.id)}
            aria-label="Moment entfernen"
            className="mom-x grid h-8 w-8 shrink-0 place-items-center rounded-full transition active:scale-90"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        ) : null;
        return m.photoUrl ? (
          <li key={m.id} className="mom-card mom-in overflow-hidden rounded-[26px]">
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.photoUrl} alt={m.note || "Foto aus der Schicht"} className="aspect-[4/3] w-full object-cover sm:aspect-[16/9] sm:max-h-[340px]" />
              <span className="mom-glass absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[15px] font-bold tabular-nums">
                {m.geo && pin}
                {timeLabel(m.at)}
              </span>
              {remove && <span className="absolute right-3 top-3">{remove}</span>}
            </div>
            {m.note && <h3 className="px-4 py-3.5 text-[16px] font-semibold leading-snug">{m.note}</h3>}
          </li>
        ) : (
          <li key={m.id} className="mom-card mom-in flex items-center gap-3 rounded-[22px] px-3.5 py-3">
            <span className="mom-time inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[15px] font-bold tabular-nums">
              {m.geo && pin}
              {timeLabel(m.at)}
            </span>
            <h3 className="min-w-0 flex-1 text-[16px] font-semibold leading-snug">{m.note}</h3>
            {remove}
          </li>
        );
      })}
    </ul>
  );
}

const QUICK = ["Alles sauber", "Material fehlt", "Schaden entdeckt", "Schlüssel übergeben", "Kunde vor Ort", "Fertig für heute"];

/** Moment festhalten: Foto und/oder Notiz — Standort + Zeit kommen automatisch dazu. */
export function StoryCapture({
  shift,
  onChanged,
}: {
  shift: Shift;
  onChanged: () => Promise<void> | void;
}) {
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const ready = Boolean(note.trim() || photo);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setPhoto(await downscale(file));
      setHint("");
    } catch {
      setHint("Das Foto ließ sich nicht lesen.");
    }
  }

  function clearPhoto() {
    setPhoto(undefined);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function save() {
    if (!ready || busy) return;
    setBusy(true);
    setHint("");
    const geo = await getGeo();
    const res = await fetch("/api/shifts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: shift.id, action: "addStory", note, photo, geo }),
    }).catch(() => null);
    if (res?.ok) {
      setNote("");
      clearPhoto();
      await onChanged();
    } else {
      setHint("Speichern hat nicht geklappt. Bitte noch einmal.");
    }
    setBusy(false);
  }

  return (
    <div className="mom-card rounded-[28px] p-3">
      {photo && (
        <div className="mom-in relative mb-3 overflow-hidden rounded-[22px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="Ausgewähltes Foto" className="aspect-[4/3] w-full object-cover" />
          <button
            type="button"
            onClick={clearPhoto}
            aria-label="Foto entfernen"
            className="mom-glass absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full transition active:scale-90"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      )}

      {/* Schnell-Vorschläge: ein Tipp schreibt den Satz ins Feld. */}
      {!note && (
        <div data-hscroll className="-mx-3 mb-3 flex gap-2 overflow-x-auto px-3 [scrollbar-width:none]">
          {QUICK.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setNote(q);
                inputRef.current?.focus();
              }}
              className="mom-chip shrink-0 rounded-full px-4 py-2.5 text-[15px] font-semibold transition active:scale-95"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      <div className="mom-field flex items-center gap-1.5 rounded-full p-1.5">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          aria-label={photo ? "Anderes Foto aufnehmen" : "Foto aufnehmen"}
          className="mom-cam grid h-11 w-11 shrink-0 place-items-center rounded-full transition active:scale-90 disabled:opacity-50"
        >
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h1.6l1.7-2.4A1.5 1.5 0 0 1 10 3.8h4a1.5 1.5 0 0 1 1.2.8L16.9 7h1.6A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5z" />
            <circle cx="12" cy="12.6" r="3.4" />
          </svg>
        </button>
        <input
          ref={inputRef}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={busy}
          onKeyDown={(e) => {
            if (e.key === "Enter") void save();
          }}
          placeholder={photo ? "Was ist zu sehen?" : "Was ist gerade passiert?"}
          aria-label="Moment beschreiben"
          className="min-w-0 flex-1 bg-transparent px-2 text-[16px] font-semibold outline-none placeholder:font-medium placeholder:text-faint"
        />
        <button
          type="button"
          onClick={() => void save()}
          disabled={!ready || busy}
          aria-label="Moment festhalten"
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition active:scale-90 ${
            ready ? "bg-ink text-paper" : "mom-send-off"
          }`}
        >
          {busy ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 19V5M5 12l7-7 7 7" />
            </svg>
          )}
        </button>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
      </div>
      {hint && <p className="px-3 pt-2.5 text-[15px] font-semibold text-danger">{hint}</p>}
    </div>
  );
}
