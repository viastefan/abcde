"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Bestätigungs-Dialog im NATIVEN Stil der jeweiligen Plattform
 * (Stefan, 12.12.2026, 19:46 Uhr — Schicht beenden direkt aus der
 * Dashboard-Karte, aber zur Sicherheit vorher fragen, „je nach
 * Android oder iOS" nativ):
 *
 * - iOS: Zentrierter UIAlertController-Look — Milchglas-Karte
 *   (Backdrop-Blur), Titel + Text zentriert, darunter die zwei
 *   Aktionen nebeneinander, durch feine Haarlinien getrennt;
 *   Abbruch in Blau, die destruktive Aktion in iOS-Rot, halbfett.
 * - Android: Material-3-Dialog — deckende Karte (28 px Radius),
 *   Titel + Text linksbündig, Aktionen als Text-Buttons rechts
 *   unten; destruktive Aktion in Material-Fehlerrot.
 * - Andere Geräte (Desktop): iOS-Stil (die App ist iOS-zuerst).
 *
 * Plattform-Erkennung über User-Agent + Touch-Punkte (iPad meldet
 * sich als Mac). Gerendert per Portal an den Body — wie das Sheet,
 * damit kein transformierter Vorfahren-Container die fixe Position
 * verzerrt. Backdrop-Tipp und Escape = Abbruch; beim Bestätigen
 * sperrt `busy` beide Aktionen, bis der Aufrufer fertig ist.
 */

type Platform = "ios" | "android" | "other";

function detectPlatform(): Platform {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent || "";
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  // iPadOS meldet sich als Mac — Touch-Punkte verraten es.
  if (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) return "ios";
  return "other";
}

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
  const [platform, setPlatform] = useState<Platform>("other");

  useEffect(() => {
    if (open) setPlatform(detectPlatform());
  }, [open ]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open || typeof document === "undefined") return null;

  const dialog =
    platform === "android" ? (
      /* ── Material 3 (Android) ─────────────────────────────── */
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className="pop-in relative w-[312px] max-w-[calc(100vw-48px)] rounded-[28px] bg-white p-6 shadow-pop"
      >
        <p className="text-[20px] font-semibold leading-snug tracking-tight">{title}</p>
        {message && <p className="mt-3 text-[14px] leading-relaxed text-soft">{message}</p>}
        <div className="mt-6 flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-full px-4 py-2 text-[14px] font-semibold text-primary transition hover:bg-primary-faint disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`rounded-full px-4 py-2 text-[14px] font-semibold transition disabled:opacity-50 ${
              destructive ? "text-[#b3261e] hover:bg-[#b3261e]/5" : "text-primary hover:bg-primary-faint"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    ) : (
      /* ── UIAlertController (iOS + übrige Geräte) ──────────── */
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className="pop-in relative w-[272px] max-w-[calc(100vw-48px)] overflow-hidden rounded-[14px] bg-white/90 text-center shadow-pop backdrop-blur-xl"
      >
        <div className="px-4 pb-3.5 pt-5">
          <p className="text-[17px] font-bold leading-tight">{title}</p>
          {message && <p className="mt-1.5 text-[14px] leading-snug text-ink/70">{message}</p>}
        </div>
        <div className="flex border-t border-black/10">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="flex-1 py-3 text-[17px] text-[#14a07c] transition active:bg-black/5 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <div className="w-px shrink-0 bg-black/10" aria-hidden />
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`flex-1 py-3 text-[17px] transition active:bg-black/5 disabled:opacity-50 ${
              destructive ? "font-semibold text-[#ff3b30]" : "font-semibold text-[#14a07c]"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    );

  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-center justify-center p-6">
      <div
        className="absolute inset-0 bg-black/40"
        onClick={busy ? undefined : onCancel}
        aria-hidden
      />
      {dialog}
    </div>,
    document.body,
  );
}
