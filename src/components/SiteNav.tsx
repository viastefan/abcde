"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "@/components/Logo";
import SiteAccountButton from "@/components/SiteAccountButton";
import { SITE_NAV } from "@/components/SiteChrome";

/**
 * Website-Kopf EXAKT nach dem forma.si-Muster (Stefan, 11.12.2026,
 * 18:36–18:37 Uhr) — mit seiner Präzisierung: Der Header ist NICHT
 * floating/eingerückt, sondern sitzt GANZ OBEN in VOLLER BREITE und
 * bleibt beim Scrollen oben stehen, während der Hero-Container
 * darunter wegrollt. Aufbau wie dort: Logo links, Menü in der Mitte
 * (Desktop), rechts die „Anfragen"-Pille + der runde Plus-/Menü-Knopf,
 * der das Menü-Panel öffnet (darin: Navigation, Anmelden, Kostenlos
 * starten). Eingeloggt steht rechts das runde Profilbild.
 * Die Info-Leiste gibt es nur auf der Startseite (forma.si-Regel);
 * sie ist in BEIDEN Modi weiß mit dunkler Schrift (wie dort).
 * Farben laufen über die Modus-Tokens (paper/ink) — in beiden Modi
 * immer voll kontrastiert. Keine Linien: Gliederung nur über Fläche
 * und Abstand.
 */
export default function SiteNav({ infoBar = false }: { infoBar?: boolean }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open ]);

  return (
    <>
      {infoBar && (
        <div className="text-inkfix" style={{ backgroundColor: "#ffffff" }}>
          <div className="flex items-center justify-between gap-4 px-4 py-2 text-[13px] font-semibold sm:px-6 lg:px-10">
            <span className="min-w-0 leading-snug">Neu: Meilensteine, Coins &amp; Prämien für dein Team</span>
            <a href="/#spiel" className="shrink-0 whitespace-nowrap text-primary transition hover:text-primary/75">
              Ansehen →
            </a>
          </div>
        </div>
      )}
      <header className="sticky top-0 z-50 w-full bg-paper/95 text-ink backdrop-blur-md">
        <div className="relative flex h-14 items-center justify-between px-4 sm:px-6 lg:px-10">
          <Link href="/" aria-label="Schifta — Startseite" className="shrink-0">
            <Logo size={30} animated={false} live className="tracking-[-0.03em]" />
          </Link>
          <nav
            className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-9 text-[15.5px] font-medium tracking-[-0.01em] text-soft lg:flex"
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
              href="/kontakt"
              className="rounded-full bg-ink px-5 py-2 text-[14px] font-semibold text-paper transition hover:opacity-85"
            >
              Anfragen
            </Link>
            <SiteAccountButton profileOnly />
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label={open ? "Menü schließen" : "Menü öffnen"}
              className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-fill transition hover:bg-line"
            >
              <span
                aria-hidden
                className={`relative block h-[13px] w-[13px] transition-transform duration-300 ${open ? "rotate-45" : ""}`}
              >
                <span className="absolute left-0 top-1/2 h-[1.8px] w-full -translate-y-1/2 rounded bg-current" />
                <span className="absolute left-1/2 top-0 h-full w-[1.8px] -translate-x-1/2 rounded bg-current" />
              </span>
            </button>
          </div>
        </div>
        {open && (
          <div className="absolute inset-x-0 top-full max-h-[calc(100dvh-56px)] overflow-y-auto bg-paper px-4 pb-6 pt-2 shadow-2xl sm:px-6 lg:px-10">
            <nav className="flex flex-col" aria-label="Menü">
              {SITE_NAV.map((n, i) => (
                <Link
                  key={n.href}
                  href={n.href}
                  className="flex items-baseline gap-3 py-3 text-[26px] font-bold leading-[1.05] tracking-tight transition hover:text-primary"
                >
                  <span className="text-[13px] font-bold text-faint">{String(i + 1).padStart(2, "0")}</span>
                  {n.label}
                </Link>
              ))}
            </nav>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/register"
                className="rounded-full bg-primary px-6 py-3 text-[14.5px] font-semibold text-white transition hover:bg-primary/85"
              >
                Kostenlos starten
              </Link>
              <Link
                href="/login"
                className="rounded-full bg-fill px-6 py-3 text-[14.5px] font-semibold text-ink transition hover:bg-line"
              >
                Anmelden
              </Link>
            </div>
          </div>
        )}
      </header>
    </>
  );
}
