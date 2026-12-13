"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useT } from "@/lib/i18n/client";

/**
 * Kopfzeilen-Aktion der Website (Stefan, 16:47 Uhr — wie forma.si):
 * - Ausgeloggt: NUR der „Kostenlos starten"-Button (kein separater
 *   Anmelden-Button mehr; die Anmeldung steht im Menü).
 * - Eingeloggt: Der blaue Button ist WEG — ganz rechts sitzt das
 *   KREISRUNDE PROFILBILD (Präzisierung 16:47 Uhr), das ein
 *   Konto-Menü öffnet (Zur App, Einstellungen, Abmelden).
 * Sitzungsbewusst über /api/auth/me — Ende-zu-Ende echt.
 */
type Me = { name: string; email: string; avatarUrl: string | null; role: string };

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export default function SiteAccountButton({
  dark = false,
  profileOnly = false,
}: {
  dark?: boolean;
  /** Nur das Profilbild zeigen (neue Kopfzeile wie forma.si: rechts
   *  stehen „Anfragen"-Pille + Menü-Knopf; „Kostenlos starten" und
   *  „Anmelden" leben im Menü). Ausgeloggt rendert die Komponente
   *  dann nichts. */
  profileOnly?: boolean;
}) {
  const [me, setMe] = useState<Me | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLSpanElement>(null);
  const { t } = useT();

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive) {
          setMe(d?.user || null);
          setLoaded(true);
        }
      })
      .catch(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open ]);

  // Bis der Status da ist: Platzhalter in Button-Größe, damit nichts springt.
  if (!loaded) {
    return profileOnly ? (
      <span className="h-[34px] w-[34px] shrink-0" aria-hidden />
    ) : (
      <span className="h-[30px] w-[118px] shrink-0" aria-hidden />
    );
  }

  if (!me && profileOnly) return null;

  if (!me) {
    return (
      <Link
        href="/register"
        className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-primary py-[5px] pl-3 pr-3.5 text-[13px] font-semibold text-white shadow-[0_2px_14px_rgba(31, 107, 92,0.35)] transition hover:bg-primary/85"
      >
        <svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden className="-mr-0.5 shrink-0">
          <circle cx="13.5" cy="6.4" r="3.1" />
          <path d="M13.5 10.6c-3.4 0-6.1 2-6.1 4.9 0 .9.7 1.6 1.6 1.6h9c.9 0 1.6-.7 1.6-1.6 0-2.9-2.7-4.9-6.1-4.9Z" />
          <path d="M2.2 9.2h3.4M1.2 13h4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" fill="none" />
        </svg>
        {t("site.cta.start")}
      </Link>
    );
  }

  return (
    <span ref={boxRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t("site.account.open")}
        aria-expanded={open}
        className="block h-[34px] w-[34px] overflow-hidden rounded-full shadow-card transition hover:opacity-90"
      >
        {me.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={me.avatarUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full w-full place-items-center bg-primary text-[12px] font-bold text-white">
            {initials(me.name)}
          </span>
        )}
      </button>
      {open && (
        <span className="absolute right-0 top-[calc(100%+10px)] z-50 block w-60 rounded-2xl bg-white p-2 text-left shadow-2xl ring-1 ring-black/10">
          <span className="block px-3 pb-2 pt-2">
            <span className="block truncate text-[14px] font-bold text-[#171410]">{me.name}</span>
            <span className="block truncate text-[12.5px] font-medium text-[#67635c]">{me.email}</span>
          </span>
          <Link href="/app" className="block rounded-xl px-3 py-2 text-[14px] font-semibold text-[#171410] transition hover:bg-[#f4f2ed]">
            {t("site.account.app")}
          </Link>
          <Link href="/app?settings=1" className="block rounded-xl px-3 py-2 text-[14px] font-semibold text-[#171410] transition hover:bg-[#f4f2ed]">
            {t("site.account.settings")}
          </Link>
          <button
            type="button"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
              window.location.reload();
            }}
            className="block w-full rounded-xl px-3 py-2 text-left text-[14px] font-semibold text-[#171410] transition hover:bg-[#f4f2ed]"
          >
            {t("site.account.logout")}
          </button>
        </span>
      )}
    </span>
  );
}
