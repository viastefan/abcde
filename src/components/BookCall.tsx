"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useT } from "@/lib/i18n/client";
import BookingFlow from "./site/BookingFlow";

/**
 * „Demo oder Erstgespräch buchen“ (Stefan, 13.12.2026): ein Knopf, zwei
 * Wege. Direkt loslegen führt in die Anmeldung, das Erstgespräch öffnet
 * den Website-Chat gleich im Anliegen „Erstgespräch buchen“ — Name und
 * Kontakt, dann melden wir uns (Lead in /api/leads, auf Wunsch per Mail).
 */
export default function BookCall({ className = "", label, direct = false }: { className?: string; label?: string; direct?: boolean }) {
  const [open, setOpen] = useState(false);
  const [flow, setFlow] = useState(false);
  const { t } = useT();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  const call = () => {
    setOpen(false);
    // Typeform-Ablauf mit Kalender (14.12.2026) statt Chat.
    setFlow(true);
  };

  return (
    <div ref={box} className="relative inline-block">
      <button
        type="button"
        aria-expanded={direct ? undefined : open}
        onClick={() => (direct ? call() : setOpen((v) => !v))}
        className={className || "book-call-btn rounded-full px-5 py-2.5 text-[15px] font-semibold transition"}
      >
        {label ?? t("site.book.default")}
      </button>
      {open && (
        <div className="book-call-pop absolute left-0 top-[calc(100%+10px)] z-40 w-[290px] rounded-[22px] p-2 text-left">
          <Link prefetch={false} href="/register" className="book-call-row block rounded-[16px] px-4 py-3" onClick={() => setOpen(false)}>
            <span className="block text-[15.5px] font-semibold text-ink">{t("site.book.direct")}</span>
            <span className="mt-0.5 block text-[14px] font-medium text-soft">{t("site.book.directSub")}</span>
          </Link>
          <button type="button" onClick={call} className="book-call-row block w-full rounded-[16px] px-4 py-3 text-left">
            <span className="block text-[15.5px] font-semibold text-ink">{t("site.book.call")}</span>
            <span className="mt-0.5 block text-[14px] font-medium text-soft">{t("site.book.callSub")}</span>
          </button>
        </div>
      )}
      <BookingFlow open={flow} onClose={() => setFlow(false)} />
    </div>
  );
}
