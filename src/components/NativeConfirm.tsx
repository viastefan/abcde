"use client";

import { createPortal } from "react-dom";
import { useEscape } from "@/lib/escape";

/**
 * Nachfrage in der Mitte (neu Stefan, 31.12.2026, 22:16: „nativ je nach Gerät mittig darstellen, sieht altmodisch aus, keine blauen Buttons
 * mehr"). Eine helle, runde Karte, Titel und Satz mittig, darunter zwei gleich breite Tasten: ruhig zurück, farbig die Handlung. Rot, wenn
 * etwas endet oder verschwindet, sonst grün. Auf Android etwas weniger rund und ohne Milchglas, so wie dort die Fenster des Systems.
 * Tipp daneben und Escape brechen ab; `busy` sperrt beide Tasten. Hängt am Body, damit kein verschobener Behälter es verrückt.
 */
export default function NativeConfirm({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = "Abbrechen",
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEscape(open, onCancel);

  if (!open || typeof document === "undefined") return null;

  const android = /Android/i.test(navigator.userAgent || "");
  return createPortal(
    <div className="nf-back" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <div className={`nf ${android ? "is-android" : ""}`} role="alertdialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {message && <p>{message}</p>}
        <div className="nf-keys">
          <button type="button" onClick={onCancel} disabled={busy}>{cancelLabel}</button>
          <button type="button" className={destructive ? "is-stop" : "is-go"} onClick={onConfirm} disabled={busy}>{busy ? <span className="shift-start-spin" aria-hidden /> : confirmLabel}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
