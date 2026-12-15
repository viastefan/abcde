"use client";

import { useEffect, useState } from "react";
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

export async function uploadFile(f: File, toEmail: string): Promise<ChatFile> {
  const total = Math.max(1, Math.ceil(f.size / CHUNK));
  const upload = crypto.randomUUID();
  for (let index = 0; index < total; index++) {
    const data = await base64(f.slice(index * CHUNK, (index + 1) * CHUNK));
    const res = await fetch("/api/chat/file", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ toEmail, upload, index, total, name: f.name, type: f.type || "application/octet-stream", data }) });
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

/** Gesendete Anhänge: Bilder groß, Videos zum Abspielen, der Rest als Karte zum Öffnen. */
export function MessageFiles({ files }: { files: ChatFile[] }) {
  return (
    <div className="cf-list">
      {files.map((f) =>
        f.type.startsWith("image/") ? (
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
