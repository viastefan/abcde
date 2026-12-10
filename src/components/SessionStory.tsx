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

/** Vertikale Story-Timeline — neuester Moment oben. Nur Anzeige. */
export function StoryTimeline({ moments }: { moments: StoryMoment[] }) {
  const sorted = [...moments].sort((a, b) => b.at.localeCompare(a.at));
  if (sorted.length === 0) return null;
  return (
    <ol className="relative ml-2 flex flex-col gap-5 border-l border-line pl-6">
      {sorted.map((m) => (
        <li key={m.id} className="relative">
          <span className="absolute -left-[31px] top-1.5 h-2.5 w-2.5 rounded-full bg-ink ring-4 ring-white" />
          <div className="flex items-start gap-3">
            {m.photoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={m.photoUrl} alt="" className="h-14 w-14 shrink-0 rounded-2xl object-cover ring-1 ring-line" />
            )}
            <div className="min-w-0">
              <p className="text-[13px] font-semibold tabular-nums text-faint">{timeLabel(m.at)} Uhr</p>
              {m.note && <p className="mt-0.5 text-[15px] leading-snug">{m.note}</p>}
              {m.geo && (
                <p className="mt-0.5 text-[12px] text-faint">
                  Standort erfasst (± {m.geo.accuracy ?? "?"} m)
                </p>
              )}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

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

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setPhoto(await downscale(file));
    } catch {
      setHint("Das Foto konnte nicht gelesen werden.");
    }
  }

  async function save() {
    if (!note.trim() && !photo) return;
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
      setPhoto(undefined);
      if (fileRef.current) fileRef.current.value = "";
      await onChanged();
    } else {
      setHint("Der Moment konnte nicht gespeichert werden.");
    }
    setBusy(false);
  }

  return (
    <div>
      <div className="flex items-center gap-2">
        <button
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          aria-label="Foto aufnehmen"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink text-white transition hover:bg-ink/70 disabled:opacity-50"
        >
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h1.6l1.7-2.4A1.5 1.5 0 0 1 10 3.8h4a1.5 1.5 0 0 1 1.2.8L16.9 7h1.6A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5z" />
            <circle cx="12" cy="12.6" r="3.4" />
          </svg>
        </button>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={busy}
          onKeyDown={(e) => {
            if (e.key === "Enter") void save();
          }}
          placeholder="Moment festhalten …"
          className="min-w-0 flex-1 rounded-full bg-white px-5 py-3.5 text-base outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-ink/70"
        />
        {(note.trim() || photo) && (
          <button
            onClick={save}
            disabled={busy}
            className="shrink-0 rounded-full bg-ink px-5 py-3 text-[15px] font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
          >
            {busy ? "…" : "Speichern"}
          </button>
        )}
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
      </div>
      {photo && (
        <div className="mt-3 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" className="h-12 w-12 rounded-xl object-cover ring-1 ring-line" />
          <button
            onClick={() => {
              setPhoto(undefined);
              if (fileRef.current) fileRef.current.value = "";
            }}
            className="text-[13px] font-medium text-faint transition hover:text-danger"
          >
            Foto entfernen
          </button>
        </div>
      )}
      {hint && <p className="mt-2 text-[13px] text-danger">{hint}</p>}
    </div>
  );
}
