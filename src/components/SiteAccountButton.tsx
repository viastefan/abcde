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

/** Die letzte Antwort gilt beim Seitenwechsel sofort weiter: Taste oder Profilbild stehen ohne Lücke da (31.12.2026). */
let bekannt: Me | null | undefined;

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
  const [me, setMe] = useState<Me | null>(bekannt ?? null);
  const [loaded, setLoaded] = useState(bekannt !== undefined);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLSpanElement>(null);
  const { t } = useT();

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive) {
          bekannt = d?.user || null;
          setMe(bekannt ?? null);
          setLoaded(true);
        }
      })
      .catch(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, []);

  // Angemeldet: „Anmelden" im Kopf ausblenden (Stefan, 16.12.2026).
  useEffect(() => {
    if (!profileOnly) document.documentElement.classList.toggle("site-authed", !!me);
  }, [me, profileOnly]);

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

  // Die Taste „Kostenlos starten" steht sofort da; nur wer angemeldet ist, bekommt stattdessen sein Profilbild.
  if (!loaded && profileOnly) return <span className="h-[30px] w-[30px] shrink-0" aria-hidden />;

  if (!me && profileOnly) return null;

  if (!me) {
    return (
      <Link prefetch={false}
        href="/register"
        onClick={(e) => {
          // Desktop (Stefan, 16.12.2026): Anmeldung im eigenen Browser-Fenster, im gewaehlten Thema. Handy/blockiert: normal navigieren.
          if (e.metaKey || e.ctrlKey || e.shiftKey || !window.matchMedia("(min-width: 1024px) and (pointer: fine)").matches) return;
          const w = 1100, h = 780;
          const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - w) / 2));
          const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - h) / 2));
          const win = window.open("/register", "schifta-login", `popup=yes,width=${w},height=${h},left=${left},top=${top}`);
          if (win) { e.preventDefault(); win.focus(); }
        }}
        className="site-cta flex items-center gap-1.5 whitespace-nowrap rounded-full bg-primary py-[5px] px-4 text-[13px] font-semibold text-white shadow-[0_2px_14px_rgba(18, 19, 20,0.35)] transition hover:bg-primary/85"
      >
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
        className="block h-[30px] w-[30px] overflow-hidden rounded-full transition active:scale-95 hover:opacity-90"
      >
        {me.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={me.avatarUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full w-full place-items-center bg-ink text-[14px] font-bold text-paper">
            {initials(me.name)}
          </span>
        )}
      </button>
      {/* Konto-Menü wie das native iOS-Menü (Stefan, 14.12.2026, 02:00 Uhr):
          Liquid Glass, Zeilen mit Zeichen rechts, Trennfuge vor Abmelden;
          am Desktop dasselbe als weiches Popover. */}
      {open && (
        <span className="im-menu im-anchored" role="menu" aria-label={t("site.account.open")}>
          <span className="im-who">
            <span className="block truncate text-[16px] font-extrabold tracking-[-0.01em]">{me.name}</span>
            <span className="block truncate text-[14px] font-semibold text-soft">{me.email}</span>
          </span>
          <span className="im-sec block">
            <Link prefetch={false} href="/app" role="menuitem" className="im-row" onClick={() => setOpen(false)}>
              <span className="im-title min-w-0 flex-1">{t("site.account.app")}</span>
              <span className="im-ic" aria-hidden>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></svg>
              </span>
            </Link>
            <Link prefetch={false} href="/app?settings=1" role="menuitem" className="im-row" onClick={() => setOpen(false)}>
              <span className="im-title min-w-0 flex-1">{t("site.account.settings")}</span>
              <span className="im-ic" aria-hidden>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></svg>
              </span>
            </Link>
          </span>
          <span className="im-sec block">
            <button
              type="button"
              role="menuitem"
              className="im-row im-danger"
              onClick={async () => {
                await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
                window.location.reload();
              }}
            >
              <span className="im-title min-w-0 flex-1 text-left">{t("site.account.logout")}</span>
              <span className="im-ic" aria-hidden>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>
              </span>
            </button>
          </span>
        </span>
      )}
    </span>
  );
}
