"use client";

import { useEffect, useRef, useState } from "react";
import Sheet from "./Sheet";

/**
 * Bild-Editor (Stefan, 23:50 Uhr): Beim Hochladen von Profilbild
 * oder Firmen-Logo wird das Bild zuerst hier bearbeitet — ziehen zum
 * Positionieren, Slider zum Zoomen, quadratischer Ausschnitt.
 * Export: 512×512 JPEG (weisser Grund, damit Logos mit Transparenz
 * nicht schwarz werden). Genutzt von SettingsView (Avatar) und
 * AdminView (Firmen-Logo) — überall derselbe Editor.
 */
export default function ImageEditor({
  open,
  file,
  title,
  onClose,
  onDone,
}: {
  open: boolean;
  file: File | null;
  title: string;
  onClose: () => void;
  onDone: (dataUrl: string) => void;
}) {
  const viewRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [vs, setVs] = useState(320);
  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });
  // Übernommen-Klick läuft (Doppel-Tipp-Schutz, ruhige Buttons).
  const [done, setDone] = useState(false);
  const drag = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    if (!open || !file) {
      setUrl(null);
      setNat(null);
      return;
    }
    const u = URL.createObjectURL(file);
    setUrl(u);
    setZoom(1);
    setOff({ x: 0, y: 0 });
    setDone(false);
    return () => URL.revokeObjectURL(u);
  }, [open, file]);

  // FLACKER-FIX (Stefan, 12.12.2026, 11:49 Uhr): Die Bühnen-Grösse
  // wird NUR beim Öffnen + beim Bild-Laden gemessen — KEIN Resize-
  // Listener mehr (der feuerte auf dem Handy bei jeder Scroll-/
  // URL-Leisten-Bewegung und liess Bild + Buttons springen). Die
  // Bühne selbst ist per aspect-square/max-w fest, sie springt nie.
  useEffect(() => {
    if (!open) return;
    if (viewRef.current) setVs(viewRef.current.clientWidth);
  }, [open ]);

  const scale = nat ? (Math.max(vs / nat.w, vs / nat.h) || 1) * zoom : 1;
  const dispW = nat ? nat.w * scale : 0;
  const dispH = nat ? nat.h * scale : 0;

  function clamp(o: { x: number; y: number }) {
    const mx = Math.max(0, (dispW - vs) / 2);
    const my = Math.max(0, (dispH - vs) / 2);
    return { x: Math.min(mx, Math.max(-mx, o.x)), y: Math.min(my, Math.max(-my, o.y)) };
  }

  function onPointerDown(e: React.PointerEvent) {
    drag.current = { sx: e.clientX, sy: e.clientY, ox: off.x, oy: off.y };
    const move = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      setOff(clamp({ x: d.ox + (ev.clientX - d.sx), y: d.oy + (ev.clientY - d.sy) }));
    };
    const up = () => {
      drag.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  function finish() {
    if (done) return;
    const img = imgRef.current;
    if (!img || !nat) return;
    setDone(true);
    const OUT = 1400; // scharf auch auf der großen Karte (Stefan, 25.12.2026); bleibt unter der 2-MB-Grenze
    const k = OUT / vs;
    const canvas = document.createElement("canvas");
    canvas.width = OUT;
    canvas.height = OUT;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, OUT, OUT);
    ctx.drawImage(
      img,
      OUT / 2 + off.x * k - (dispW * k) / 2,
      OUT / 2 + off.y * k - (dispH * k) / 2,
      dispW * k,
      dispH * k,
    );
    onDone(canvas.toDataURL("image/jpeg", 0.92));
  }

  return (
    <Sheet open={open} onClose={onClose} label={title}>
      <div className="px-1 pb-2 pt-1">
        <h3 className="text-headline font-bold tracking-tight">{title}</h3>
        <div
          ref={viewRef}
          onPointerDown={onPointerDown}
          className="relative mx-auto mt-5 aspect-square w-full max-w-[340px] cursor-grab touch-none select-none overflow-hidden rounded-[28px] bg-fill active:cursor-grabbing"
        >
          {url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              ref={imgRef}
              src={url}
              alt=""
              draggable={false}
              onLoad={(e) => {
                const el = e.currentTarget;
                setNat({ w: el.naturalWidth, h: el.naturalHeight });
                if (viewRef.current) setVs(viewRef.current.clientWidth);
              }}
              className="absolute left-1/2 top-1/2 max-w-none transition-opacity duration-300"
              style={{
                width: dispW || undefined,
                height: dispH || undefined,
                opacity: nat ? 1 : 0,
                transform: `translate(-50%, -50%) translate(${off.x}px, ${off.y}px)`,
              }}
            />
          )}
        </div>
        <div className="mx-auto mt-5 flex max-w-[340px] items-center gap-3">
          <span className="text-[14px] font-semibold text-faint">−</span>
          <input
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(e) => {
              setZoom(Number(e.target.value));
              setOff((o) => clamp(o));
            }}
            aria-label="Zoom"
            className="min-w-0 flex-1 accent-[#1a1916]"
          />
          <span className="text-[15px] font-semibold text-faint">+</span>
        </div>
        <p className="mt-2 text-center text-[14px] text-faint">Ziehen zum Positionieren</p>
        <div className="mt-5 flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 rounded-full bg-fill py-3 text-base font-semibold transition hover:bg-line"
          >
            Abbrechen
          </button>
          <button
            onClick={finish}
            disabled={!nat || done}
            className="flex-1 rounded-full bg-ink py-3 text-base font-semibold text-paper transition hover:opacity-90 disabled:opacity-50"
          >
            {done ? "Einen Moment …" : "Übernehmen"}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
