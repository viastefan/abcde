"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import type { ChatFile } from "@/lib/types";

/** Anhänge im Chat (App: ChatAttachments.swift). Große Dateien gehen in Stücken hoch. */
const CHUNK = 3 * 1024 * 1024;
export const MAX_FILE = 25 * 1024 * 1024;
const url = (id: string) => `/api/chat/file?id=${id}`;

const base64 = (b: Blob) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] || "");
    r.onerror = () => no(r.error);
    r.readAsDataURL(b);
  });

/** Fotos auf handliche 2000 px bringen, alles andere bleibt, wie es ist. */
export async function prepare(f: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(f.type) || f.size < 1_500_000) return f;
  try {
    const img = await createImageBitmap(f);
    const k = Math.min(1, 2000 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.82));
    return b ? new File([b], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : f;
  } catch {
    return f;
  }
}

export async function uploadFile(f: File, toEmail: string, secs?: number): Promise<ChatFile> {
  const total = Math.max(1, Math.ceil(f.size / CHUNK));
  const upload = crypto.randomUUID();
  for (let index = 0; index < total; index++) {
    const data = await base64(f.slice(index * CHUNK, (index + 1) * CHUNK));
    const res = await fetch("/api/chat/file", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ toEmail, upload, index, total, secs, name: f.name, type: f.type || "application/octet-stream", data }) });
    const d = (await res.json().catch(() => null)) as { file?: ChatFile; error?: string } | null;
    if (!res.ok) throw new Error(d?.error || "");
    if (d?.file) return d.file;
  }
  throw new Error("");
}

const size = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB`);

export function FileGlyph({ type }: { type: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {type.startsWith("video/") ? <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /> : <><path d="M13.5 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z" /><path d="M13.5 3v5.5H19" /></>}
    </svg>
  );
}

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * Sprachnachricht (22.12.2026): Abspielen, Fortschritt, Dauer. Die Datei wird beim ersten Tipp
 * ganz geladen und aus dem Speicher gespielt: Safari spielt Ton sonst nur mit Teil-Abrufen,
 * die unsere Datei-Route nicht anbietet. Es läuft immer nur eine Nachricht.
 */
export function VoiceNote({ file }: { file: ChatFile }) {
  const { t } = useT();
  const ref = useRef<HTMLAudioElement | null>(null);
  const [src, setSrc] = useState("");
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(false);
  const [at, setAt] = useState(0);
  const [len, setLen] = useState(file.secs || 0);
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  async function toggle() {
    const a = ref.current;
    if (!a || busy) return;
    if (on) return a.pause();
    if (!src) {
      setBusy(true);
      const b = await fetch(url(file.id)).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
      setBusy(false);
      if (!b) return setBad(true);
      const u = URL.createObjectURL(new Blob([b], { type: file.type }));
      setSrc(u);
      a.src = u;
    }
    document.querySelectorAll<HTMLAudioElement>("audio.cf-au").forEach((o) => { if (o !== a) o.pause(); });
    a.play().catch(() => setBad(true));
  }
  const pct = len > 0 ? Math.min(100, (at / len) * 100) : 0;
  return (
    <div className={`cf-voice ${bad ? "is-bad" : ""}`}>
      <button type="button" onClick={() => void toggle()} aria-label={on ? t("chat.voicePause") : t("chat.voicePlay")}>
        {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden /> : on ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><rect x="6" y="5" width="4.4" height="14" rx="1.4" /><rect x="13.6" y="5" width="4.4" height="14" rx="1.4" /></svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8A.8.8 0 0 0 8 5.2z" /></svg>
        )}
      </button>
      <span className="cf-vmid">
        <b>{bad ? t("chat.voiceBad") : t("chat.voiceMsg")}</b>
        <span
          className="cf-vbar"
          onClick={(e) => {
            const a = ref.current;
            if (!a || !src || !Number.isFinite(a.duration)) return;
            const r = e.currentTarget.getBoundingClientRect();
            a.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * a.duration;
          }}
        >
          <i style={{ width: `${pct}%` }} />
        </span>
      </span>
      <time>{mmss(on || at > 0 ? at : len)}</time>
      <audio
        ref={ref}
        className="cf-au"
        preload="none"
        onPlay={() => setOn(true)}
        onPause={() => setOn(false)}
        onEnded={() => { setOn(false); setAt(0); }}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setLen(d); }}
      />
    </div>
  );
}

/** Gesendete Anhänge: Bilder groß, Videos zum Abspielen, der Rest als Karte zum Öffnen. */
export function MessageFiles({ files }: { files: ChatFile[] }) {
  return (
    <div className="cf-list">
      {files.map((f) =>
        f.type.startsWith("audio/") ? (
          <VoiceNote key={f.id} file={f} />
        ) : f.type.startsWith("image/") ? (
          <a key={f.id} href={url(f.id)} target="_blank" rel="noreferrer" className="cf-pic">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url(f.id)} alt={f.name} loading="lazy" />
          </a>
        ) : (
          <a key={f.id} href={url(f.id)} target="_blank" rel="noreferrer" className="cf-card">
            <i><FileGlyph type={f.type} /></i>
            <span><b>{f.name}</b>{size(f.size)}</span>
          </a>
        ),
      )}
    </div>
  );
}

/** Noch nicht gesendet, über dem Feld. */
export function DraftTray({ files, onRemove, label }: { files: File[]; onRemove: (i: number) => void; label: string }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const u = files.map((f) => (f.type.startsWith("image/") ? URL.createObjectURL(f) : ""));
    setUrls(u);
    return () => u.forEach((x) => x && URL.revokeObjectURL(x));
  }, [files]);
  return (
    <div className="cf-tray">
      {files.map((f, i) => (
        <span key={`${f.name}-${i}`} className={urls[i] ? "is-img" : ""}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {urls[i] ? <img src={urls[i]} alt="" /> : <><FileGlyph type={f.type} /><b>{f.name}</b></>}
          <button type="button" aria-label={label} onClick={() => onRemove(i)}>×</button>
        </span>
      ))}
    </div>
  );
}
