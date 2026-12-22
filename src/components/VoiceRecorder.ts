"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Sprachnachricht aufnehmen (22.12.2026). Antippen startet, Senden oder Verwerfen beendet.
 * Bevorzugt wird MP4/AAC, weil das jedes Gerät abspielt (auch die iPhone-App); sonst WebM/Opus.
 * Nach `MAX` Sekunden endet die Aufnahme von selbst und wird gesendet.
 */
export const VOICE_MAX = 300;
// Reihenfolge: AAC in MP4 (spielt überall), dann Opus in WebM, erst danach „irgendein MP4" (kann Opus in MP4 sein).
const TYPES = ["audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"];

export const canRecord = () =>
  typeof window !== "undefined" && typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);

export function useVoice(onDone: (file: File, secs: number) => void) {
  const [on, setOn] = useState(false);
  const [secs, setSecs] = useState(0);
  const [error, setError] = useState<"" | "denied" | "none">("");
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const keep = useRef(false);
  const began = useRef(0);
  const tick = useRef<number | null>(null);
  const done = useRef(onDone);
  done.current = onDone;

  const release = useCallback(() => {
    if (tick.current) window.clearInterval(tick.current);
    tick.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    rec.current = null;
    setOn(false);
  }, []);

  const stop = useCallback((send: boolean) => {
    keep.current = send;
    const r = rec.current;
    if (r && r.state !== "inactive") r.stop();
    else release();
  }, [release]);

  const start = useCallback(async () => {
    if (rec.current) return;
    setError("");
    if (!canRecord()) return setError("none");
    let s: MediaStream;
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      return setError((e as DOMException)?.name === "NotFoundError" ? "none" : "denied");
    }
    const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    let r: MediaRecorder;
    try {
      r = new MediaRecorder(s, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 48_000 });
    } catch {
      s.getTracks().forEach((t) => t.stop());
      return setError("none");
    }
    const parts: Blob[] = [];
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    r.onstop = () => {
      const len = Math.max(1, Math.round((Date.now() - began.current) / 1000));
      const mime = (r.mimeType || type || "audio/webm").split(";")[0];
      release();
      // Unter einer Sekunde war es ein Versehen.
      if (!keep.current || !parts.length || Date.now() - began.current < 700) return;
      const ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
      done.current(new File(parts, `Sprachnachricht.${ext}`, { type: mime }), Math.min(len, VOICE_MAX));
    };
    stream.current = s;
    rec.current = r;
    began.current = Date.now();
    keep.current = false;
    setSecs(0);
    setOn(true);
    r.start(1000);
    tick.current = window.setInterval(() => {
      const n = Math.floor((Date.now() - began.current) / 1000);
      setSecs(n);
      if (n >= VOICE_MAX) stop(true);
    }, 250);
  }, [release, stop]);

  // Seite verlassen = Mikrofon aus, nichts wird gesendet.
  useEffect(() => () => { keep.current = false; const r = rec.current; if (r && r.state !== "inactive") r.stop(); stream.current?.getTracks().forEach((t) => t.stop()); if (tick.current) window.clearInterval(tick.current); }, []);

  return { on, secs, error, start, stop, clearError: () => setError("") };
}
