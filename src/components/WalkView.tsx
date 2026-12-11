"use client";

import { useEffect, useRef, useState } from "react";
import { CATEGORY_LABEL, suggestCategory } from "@/lib/summary";
import type { WalkCategory, Walkthrough } from "@/lib/types";
import { SignaturePad } from "./Clock";

const inputCls =
  "w-full rounded-2xl bg-white px-4 py-3 text-base outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-ink/70";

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

/** Foto clientseitig verkleinern (max. 1280 px, JPEG) — spart Upload + Speicher. */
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
function dateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
}

const CAT_STYLE: Record<WalkCategory, string> = {
  ok: "bg-live/10 text-live",
  mangel: "bg-warn/10 text-warn",
  dringend: "bg-danger/10 text-danger",
};

export default function WalkView() {
  const [walks, setWalks] = useState<Walkthrough[]>([]);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [category, setCategory] = useState<WalkCategory>("ok");
  const [photo, setPhoto] = useState<string | undefined>(undefined);
  const [sendTo, setSendTo] = useState<Record<string, string>>({});
  const [signOpen, setSignOpen] = useState(false);
  const [signName, setSignName] = useState("");
  const [signImage, setSignImage] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    const res = await fetch("/api/walkthroughs", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setWalks((await res.json()).walks || []);
  }
  useEffect(() => {
    void load();
  }, []);

  const active = walks.find((w) => w.status === "running");
  const finished = walks.filter((w) => w.status === "done");

  async function start() {
    if (!title.trim()) return;
    setBusy(true);
    const res = await fetch("/api/walkthroughs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    }).catch(() => null);
    if (res?.ok) {
      setTitle("");
      await load();
    }
    setBusy(false);
  }

  async function addEntry() {
    if (!active || !note.trim()) return;
    setBusy(true);
    setHint("");
    const geo = await getGeo();
    const res = await fetch("/api/walkthroughs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: active.id, action: "addEntry", note, category, photo, geo }),
    }).catch(() => null);
    if (res?.ok) {
      setNote("");
      setCategory("ok");
      setPhoto(undefined);
      if (fileRef.current) fileRef.current.value = "";
      await load();
    } else {
      setHint("Speichern fehlgeschlagen.");
    }
    setBusy(false);
  }

  /** Abschluss — optional mit eigener Unterschrift (Arbeitsschein, Bündel 8). */
  async function finishWalk() {
    if (!active) return;
    if (signImage && !signName.trim()) {
      setHint("Bitte Namen eintragen.");
      return;
    }
    setBusy(true);
    await fetch("/api/walkthroughs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: active.id,
        action: "finish",
        ...(signImage ? { signature: { name: signName.trim(), image: signImage } } : {}),
      }),
    }).catch(() => undefined);
    setSignOpen(false);
    setSignImage(undefined);
    setSignName("");
    await load();
    setBusy(false);
  }

  async function patch(id: string, action: string) {
    setBusy(true);
    await fetch("/api/walkthroughs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    }).catch(() => undefined);
    await load();
    setBusy(false);
  }

  async function send(id: string) {
    const to = (sendTo[id] || "").trim();
    if (!to) return;
    setBusy(true);
    setHint("");
    const res = await fetch("/api/walkthroughs/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, to }),
    }).catch(() => null);
    if (res?.ok) {
      await load();
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setHint(data.error || "Versand fehlgeschlagen.");
    }
    setBusy(false);
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setPhoto(await downscale(file));
    } catch {
      setHint("Foto nicht lesbar.");
    }
  }

  return (
    <section>
      <h2 className="text-headline font-bold tracking-tight">Rundgang</h2>

      {!active && (
        <div className="mt-6 flex flex-col gap-2 rounded-card p-5 ring-1 ring-line lg:max-w-2xl">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Objekt" className={inputCls} />
          <button
            onClick={start}
            disabled={busy || !title.trim()}
            className="rounded-full bg-ink px-6 py-3 text-base font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
          >
            Starten
          </button>
        </div>
      )}

      {active && (
        <div className="mt-6 rounded-card p-5 ring-1 ring-line">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-semibold tracking-tight">{active.title}</h3>
            <span className="text-[13px] text-faint">seit {timeLabel(active.startedAt)} Uhr · {active.entries.length} Einträge</span>
          </div>

          <div className="mt-4 flex flex-col gap-2">
            <input
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setCategory(suggestCategory(e.target.value));
              }}
              placeholder="Was fällt auf?"
              className={inputCls}
            />
            <div className="flex gap-2">
              {(Object.keys(CATEGORY_LABEL) as WalkCategory[]).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={`flex-1 rounded-full px-3 py-2 text-[13px] font-semibold transition ${
                    category === cat ? "bg-ink text-white" : "bg-white ring-1 ring-line hover:bg-fill"
                  }`}
                >
                  {CATEGORY_LABEL[cat]}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <label className="flex-1 cursor-pointer rounded-full bg-white px-5 py-2.5 text-center text-sm font-semibold ring-1 ring-line transition hover:bg-fill">
                {photo ? "Foto ersetzen" : "Foto aufnehmen"}
                <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
              </label>
              {photo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt="Rundgang-Foto" className="h-11 w-11 rounded-xl object-cover" />
              )}
              <button
                onClick={addEntry}
                disabled={busy || !note.trim()}
                className="flex-1 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
              >
                Speichern
              </button>
            </div>
            {hint && <p className="text-[13px] text-soft">{hint}</p>}
          </div>

          {active.entries.length > 0 && (
            <ul className="mt-5 flex flex-col gap-2">
              {[...active.entries].reverse().map((e) => (
                <li key={e.id} className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 ring-1 ring-fill">
                  {e.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={e.photoUrl} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
                  ) : (
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-fill text-faint">•</span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{e.note}</p>
                    <p className="text-[12px] text-faint">
                      {timeLabel(e.at)} Uhr{e.geo ? " · Standort ✓" : ""}
                    </p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${CAT_STYLE[e.category]}`}>
                    {CATEGORY_LABEL[e.category]}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {/* Eigene Unterschrift am Rundgang-Ende (optional, Bündel 8) */}
          <div className="mt-5 border-t border-divider pt-4">
            {signImage ? (
              <p className="flex items-center gap-3 text-[13px] text-soft">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={signImage} alt="Eigene Unterschrift" className="h-10 rounded-lg bg-white px-2 py-1 ring-1 ring-line" />
                Unterschrift übernommen
                <button onClick={() => setSignImage(undefined)} className="font-medium text-faint transition hover:text-ink">
                  Entfernen
                </button>
              </p>
            ) : (
              <button
                onClick={() => setSignOpen((v) => !v)}
                className="text-[13px] font-semibold text-ink transition hover:opacity-70"
              >
                Selbst unterschreiben {signOpen ? "▾" : "▸"}
              </button>
            )}
            {signOpen && !signImage && (
              <div className="mt-3">
                <input
                  value={signName}
                  onChange={(e) => setSignName(e.target.value)}
                  placeholder="Dein Name"
                  className="mb-2.5 w-full rounded-2xl bg-white px-4 py-2.5 text-sm outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-ink/70"
                  aria-label="Dein Name"
                />
                <SignaturePad onSave={(dataUrl) => setSignImage(dataUrl)} busy={busy} />
              </div>
            )}
          </div>

          <button
            onClick={() => void finishWalk()}
            disabled={busy || active.entries.length === 0}
            className="mt-4 w-full rounded-full bg-ink px-6 py-3 text-base font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
          >
            Abschließen
          </button>
        </div>
      )}

      {finished.length > 0 && (
        <>
          <h3 className="mt-8 text-base font-semibold tracking-tight">Fertig</h3>
          <ul className="mt-3 flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start">
            {finished.map((w) => (
              <li key={w.id} className="rounded-card px-5 py-4 ring-1 ring-line">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold tracking-tight">{w.title}</span>
                  <span className="text-[13px] text-faint">{dateLabel(w.startedAt)}</span>
                </div>
                {w.report && (
                  <>
                    <p className="mt-1 text-sm text-soft">
                      {w.report.counts.dringend}× dringend · {w.report.counts.mangel}× zu verbessern · {w.report.counts.ok}× in Ordnung
                      {w.report.sentTo ? ` · an ${w.report.sentTo} gesendet` : ""}
                      {w.signature ? ` · Unterschrieben · ${w.signature.name}` : ""}
                    </p>
                    <pre className="mt-3 whitespace-pre-wrap rounded-2xl bg-white p-4 font-sans text-[13px] leading-[1.5] text-soft ring-1 ring-fill">
                      {w.report.summary}
                    </pre>
                    <div className="mt-3 flex gap-2">
                      <input
                        value={sendTo[w.id] || ""}
                        onChange={(e) => setSendTo((prev) => ({ ...prev, [w.id]: e.target.value }))}
                        placeholder="E-Mail"
                        inputMode="email"
                        className="min-w-0 flex-1 rounded-2xl bg-white px-4 py-2.5 text-sm outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-ink/70"
                      />
                      <button
                        onClick={() => send(w.id)}
                        disabled={busy || !(sendTo[w.id] || "").trim()}
                        className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                      >
                        Senden
                      </button>
                    </div>
                  </>
                )}
                <button
                  onClick={() => patch(w.id, "delete")}
                  disabled={busy}
                  className="mt-2 text-[13px] font-medium text-faint transition hover:text-danger"
                >
                  Löschen
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {hint && finished.length > 0 && <p className="mt-3 text-[13px] text-soft">{hint}</p>}
    </section>
  );
}
