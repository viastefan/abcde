"use client";

import { useEffect, useRef, useState } from "react";
import { CATEGORY_LABEL, suggestCategory } from "@/lib/summary";
import type { WalkCategory, Walkthrough } from "@/lib/types";

const inputCls =
  "w-full rounded-2xl bg-white px-4 py-3 text-base outline-none ring-1 ring-neutral-200 placeholder:text-neutral-400 focus:ring-2 focus:ring-neutral-900/70";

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
  ok: "bg-neutral-100 text-neutral-500",
  mangel: "bg-amber-100 text-amber-800",
  dringend: "bg-red-100 text-red-700",
};

export default function WalkView() {
  const [walks, setWalks] = useState<Walkthrough[]>([]);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [category, setCategory] = useState<WalkCategory>("ok");
  const [photo, setPhoto] = useState<string | undefined>(undefined);
  const [sendTo, setSendTo] = useState<Record<string, string>>({});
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
      setHint("Eintrag konnte nicht gespeichert werden.");
    }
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
      setHint(data.error || "Versand hat nicht geklappt.");
    }
    setBusy(false);
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setPhoto(await downscale(file));
    } catch {
      setHint("Foto konnte nicht gelesen werden.");
    }
  }

  return (
    <section className="pb-16">
      <h2 className="text-lg font-semibold tracking-tight">Rundgang</h2>
      <p className="mt-1 text-sm text-neutral-400">
        Zustand vor Ort dokumentieren — Foto, Notiz, Standort. Am Ende fasst die App alles zu einem Bericht zusammen und meldet ihn weiter.
      </p>

      {!active && (
        <div className="mt-6 flex flex-col gap-2 rounded-[28px] bg-neutral-50 p-5">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Objekt, z. B. Fitnessstudio Landshut" className={inputCls} />
          <button
            onClick={start}
            disabled={busy || !title.trim()}
            className="rounded-full bg-[var(--color-accent)] px-6 py-3 text-base font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
          >
            Rundgang starten
          </button>
        </div>
      )}

      {active && (
        <div className="mt-6 rounded-[28px] bg-neutral-50 p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-semibold tracking-tight">{active.title}</h3>
            <span className="text-[13px] text-neutral-400">seit {timeLabel(active.startedAt)} Uhr · {active.entries.length} Einträge</span>
          </div>

          <div className="mt-4 flex flex-col gap-2">
            <input
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setCategory(suggestCategory(e.target.value));
              }}
              placeholder="Was fällt auf? z. B. 'Umkleide dreckig' oder 'Alles sauber'"
              className={inputCls}
            />
            <div className="flex gap-2">
              {(Object.keys(CATEGORY_LABEL) as WalkCategory[]).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={`flex-1 rounded-full px-3 py-2 text-[13px] font-semibold transition ${
                    category === cat ? "bg-neutral-900 text-white" : "bg-white ring-1 ring-neutral-200 hover:bg-neutral-100"
                  }`}
                >
                  {CATEGORY_LABEL[cat]}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <label className="flex-1 cursor-pointer rounded-full bg-white px-5 py-2.5 text-center text-sm font-semibold ring-1 ring-neutral-200 transition hover:bg-neutral-100">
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
                className="flex-1 rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700 disabled:opacity-50"
              >
                Eintrag speichern
              </button>
            </div>
            {hint && <p className="text-[13px] text-neutral-500">{hint}</p>}
          </div>

          {active.entries.length > 0 && (
            <ul className="mt-5 flex flex-col gap-2">
              {[...active.entries].reverse().map((e) => (
                <li key={e.id} className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 ring-1 ring-neutral-100">
                  {e.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={e.photoUrl} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
                  ) : (
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-neutral-100 text-neutral-400">•</span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{e.note}</p>
                    <p className="text-[12px] text-neutral-400">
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

          <button
            onClick={() => patch(active.id, "finish")}
            disabled={busy || active.entries.length === 0}
            className="mt-5 w-full rounded-full bg-neutral-900 px-6 py-3 text-base font-semibold text-white transition hover:bg-neutral-700 disabled:opacity-50"
          >
            Rundgang abschließen & Bericht erstellen
          </button>
        </div>
      )}

      {finished.length > 0 && (
        <>
          <h3 className="mt-8 text-base font-semibold tracking-tight">Abgeschlossene Rundgänge</h3>
          <ul className="mt-3 flex flex-col gap-3">
            {finished.map((w) => (
              <li key={w.id} className="rounded-3xl bg-neutral-50 px-5 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold tracking-tight">{w.title}</span>
                  <span className="text-[13px] text-neutral-400">{dateLabel(w.startedAt)}</span>
                </div>
                {w.report && (
                  <>
                    <p className="mt-1 text-sm text-neutral-500">
                      {w.report.counts.dringend}× dringend · {w.report.counts.mangel}× zu verbessern · {w.report.counts.ok}× in Ordnung
                      {w.report.sentTo ? ` · Bericht an ${w.report.sentTo} gesendet` : ""}
                    </p>
                    <pre className="mt-3 whitespace-pre-wrap rounded-2xl bg-white p-4 font-sans text-[13px] leading-relaxed text-neutral-600 ring-1 ring-neutral-100">
                      {w.report.summary}
                    </pre>
                    <div className="mt-3 flex gap-2">
                      <input
                        value={sendTo[w.id] || ""}
                        onChange={(e) => setSendTo((prev) => ({ ...prev, [w.id]: e.target.value }))}
                        placeholder="Bericht an E-Mail senden …"
                        inputMode="email"
                        className="min-w-0 flex-1 rounded-2xl bg-white px-4 py-2.5 text-sm outline-none ring-1 ring-neutral-200 placeholder:text-neutral-400 focus:ring-2 focus:ring-neutral-900/70"
                      />
                      <button
                        onClick={() => send(w.id)}
                        disabled={busy || !(sendTo[w.id] || "").trim()}
                        className="rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700 disabled:opacity-50"
                      >
                        Senden
                      </button>
                    </div>
                  </>
                )}
                <button
                  onClick={() => patch(w.id, "delete")}
                  disabled={busy}
                  className="mt-2 text-[13px] font-medium text-neutral-400 transition hover:text-red-600"
                >
                  Löschen
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {hint && finished.length > 0 && <p className="mt-3 text-[13px] text-neutral-500">{hint}</p>}
    </section>
  );
}
