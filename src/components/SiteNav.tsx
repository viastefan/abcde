"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "@/components/Logo";
import SiteAccountButton from "@/components/SiteAccountButton";
import InstallButton from "@/components/InstallButton";
import { SITE_NAV } from "@/lib/sitenav";

/**
 * Website-Kopf EXAKT nach dem forma.si-Muster (Stefan, 11.12.2026,
 * 18:36–18:37 Uhr) — mit seiner Präzisierung: Der Header ist NICHT
 * floating/eingerückt, sondern sitzt GANZ OBEN in VOLLER BREITE und
 * bleibt beim Scrollen oben stehen, während der Hero-Container
 * darunter wegrollt. Aufbau wie dort: Logo links, Menü in der Mitte
 * (Desktop), rechts „Kostenlos starten" + der runde Plus-/Menü-Knopf,
 * der das Menü-Panel öffnet (darin: Navigation, Anmelden, Kostenlos
 * starten). Eingeloggt steht rechts das runde Profilbild.
 * Farben laufen über die Modus-Tokens (paper/ink) — in beiden Modi
 * immer voll kontrastiert. Keine Linien: Gliederung nur über Fläche
 * und Abstand.
 */
/** Such-Index des Menüs: Hauptnavigation + die wichtigsten Ziele. */
const MENU_SEARCH = [
  ...SITE_NAV,
  { href: "/blog", label: "Blog & Anleitungen" },
  { href: "/sicherheit", label: "Sicherheit & Garantie" },
  { href: "/docs", label: "Docs & Hilfe" },
  { href: "/kontakt", label: "Kontakt" },
  { href: "/login", label: "Anmelden" },
  { href: "/register", label: "Kostenlos starten" },
];

// infoBar bleibt als Prop erhalten (alte Aufrufer), zeigt aber nichts mehr:
// Website-Umbau 13.12.2026 — keine Info-Leiste über dem Kopf.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export default function SiteNav(_props: { infoBar?: boolean } = {}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open ]);

  const results = query.trim()
    ? MENU_SEARCH.filter((n) => n.label.toLowerCase().includes(query.trim().toLowerCase()))
    : null;

  return (
    <>
      <header className="sticky top-0 z-50 w-full bg-paper text-ink">
        <div className="relative flex h-14 items-center justify-between px-4 sm:px-6 lg:px-10">
          <Link href="/" aria-label="Schifta — Startseite" className="shrink-0">
            <Logo size={30} animated={false} className="tracking-[-0.03em]" />
          </Link>
          <nav
            className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-7 text-[15.5px] font-semibold tracking-[-0.01em] text-soft lg:flex"
            aria-label="Hauptmenü"
          >
            {SITE_NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className="underline-offset-8 transition hover:text-ink hover:underline hover:decoration-primary/50 hover:decoration-2"
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2.5">
            <Link
              href="/register?von=kopf"
              className="site-btn hidden rounded-full px-5 py-2 text-[15px] font-bold transition sm:inline-flex"
            >
              Kostenlos starten
            </Link>
            <SiteAccountButton profileOnly />
            <InstallButton variant="nav" className="sm:hidden" />
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label={open ? "Menü schließen" : "Menü öffnen"}
              className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-fill transition hover:bg-line"
            >
              <span aria-hidden className="relative block h-[10px] w-[16px]">
                <span className={`absolute left-0 h-[1.8px] w-full rounded bg-current transition-all duration-300 ${open ? "top-1/2 -translate-y-1/2 rotate-45" : "top-0"}`} />
                <span className={`absolute left-0 h-[1.8px] w-full rounded bg-current transition-all duration-300 ${open ? "top-1/2 -translate-y-1/2 -rotate-45" : "bottom-0"}`} />
              </span>
            </button>
          </div>
        </div>
        {/* Menü (Stefan, 22:19 Uhr): Hintergrund VERDUNKELT,
            smoothes Auf-/Zu-Verhalten, SUCHE im Menü, ruhige
            Typografie, KEINE Linien. Bleibt montiert, damit das
            Schließen weich ausblenden kann. */}
        <div
          className={`absolute inset-x-0 top-full max-h-[calc(100dvh-56px)] overflow-y-auto bg-paper px-4 pb-7 pt-3 shadow-2xl transition-all duration-300 ease-out sm:px-6 lg:px-10 ${
            open ? "visible translate-y-0 opacity-100" : "invisible -translate-y-2 opacity-0"
          }`}
        >
          {/* Suche im Menü */}
          <div className="flex items-center gap-2.5 rounded-full bg-fill px-4 py-3">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden className="shrink-0 text-faint">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.8-3.8" />
            </svg>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Suchen …"
              aria-label="Im Menü suchen"
              className="min-w-0 flex-1 bg-transparent text-[16px] font-medium text-ink outline-none placeholder:text-faint"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label="Suche leeren" className="shrink-0 text-[15px] font-bold text-soft transition hover:text-ink">
                ✕
              </button>
            )}
          </div>

          {results ? (
            <nav className="mt-3 flex flex-col" aria-label="Suchergebnisse">
              {results.length === 0 && (
                <p className="px-2 py-4 text-[16px] font-medium text-soft">Nichts gefunden für „{query}".</p>
              )}
              {results.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  className="rounded-2xl px-2 py-3 text-[19px] font-bold tracking-tight transition hover:bg-fill hover:bg-fill"
                >
                  {n.label}
                </Link>
              ))}
            </nav>
          ) : (
            <nav className="mt-2 flex flex-col" aria-label="Menü">
              {SITE_NAV.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  className="rounded-2xl px-2 py-3 text-[26px] font-extrabold leading-[1.1] tracking-[-0.02em] transition hover:bg-fill"
                >
                  {n.label}
                </Link>
              ))}
            </nav>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <Link
              href="/register?von=menue"
              className="site-btn inline-flex h-12 items-center rounded-full px-6 text-[16px] font-bold transition"
            >
              Kostenlos starten
            </Link>
            <Link href="/login" className="px-4 py-3 text-[16px] font-bold text-ink transition hover:text-soft">
              Anmelden
            </Link>
          </div>
        </div>
      </header>
      {/* Verdunkelung hinter dem Menü — bewusst AUSSERHALB des
          Headers (sein backdrop-blur würde fixed sonst verbiegen). */}
      <div
        aria-hidden={!open}
        className={`fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] transition-opacity duration-300 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={() => setOpen(false)}
      />
    </>
  );
}
