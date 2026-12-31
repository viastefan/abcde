"use client";

import Image from "next/image";
import Link from "next/link";
import Sheet from "./Sheet";
import { BRAND } from "@/lib/brand";

export type GuidePlatform = "ios" | "android" | "mac";

/**
 * Installations-Anleitung im App-Sheet-Standard (Sheet.tsx): wenige
 * Schritte, jeder mit dem echten System-Symbol des Geräts — iOS teilt
 * über das Teilen-Symbol in den Home-Bildschirm, Android über das
 * Browser-Menü, macOS-Safari über „Zum Dock hinzufügen".
 */

function GlyphShare() {
  // SF „square.and.arrow.up": Pfeil aus dem offenen Quadrat.
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3v11" />
      <path d="M7.8 6.2 12 2l4.2 4.2" />
      <path d="M9.5 5.5H7a2 2 0 0 0-2 2V20a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7.5a2 2 0 0 0-2-2h-2.5" />
    </svg>
  );
}

function GlyphPlusApp() {
  // SF „plus.app": Plus im abgerundeten Quadrat („Zum Home-Bildschirm"/„App installieren").
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />
      <path d="M12 8.5v7M8.5 12h7" />
    </svg>
  );
}

function GlyphCheck() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8.8 12.4 2.2 2.2 4.2-4.6" />
    </svg>
  );
}

function GlyphMenuDots() {
  // Android-Browser-Menü (drei Punkte senkrecht).
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <circle cx="12" cy="5.5" r="1.9" />
      <circle cx="12" cy="12" r="1.9" />
      <circle cx="12" cy="18.5" r="1.9" />
    </svg>
  );
}

function GlyphMenuBars() {
  // macOS-Menüleiste („Ablage").
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
      <path d="M4.5 7h15M4.5 12h15M4.5 17h15" />
    </svg>
  );
}

interface Step {
  glyph: React.ReactNode;
  text: React.ReactNode;
}

const STEPS: Record<GuidePlatform, Step[]> = {
  ios: [
    {
      glyph: <GlyphShare />,
      text: (
        <>
          Tippe in Safari auf das <strong>Teilen-Symbol</strong>. Du siehst es nicht? Dann zuerst auf die drei Punkte neben der Adresse.
        </>
      ),
    },
    {
      glyph: <GlyphPlusApp />,
      text: (
        <>
          Wähle <strong>„Zum Home-Bildschirm“</strong> in der Liste.
        </>
      ),
    },
    {
      glyph: <GlyphCheck />,
      text: (
        <>
          Tippe oben auf <strong>„Hinzufügen“</strong> — fertig. {BRAND.name} startet jetzt wie
          eine App.
        </>
      ),
    },
  ],
  android: [
    {
      glyph: <GlyphMenuDots />,
      text: (
        <>
          Tippe oben rechts auf das <strong>Menü</strong> deines Browsers.
        </>
      ),
    },
    {
      glyph: <GlyphPlusApp />,
      text: (
        <>
          Wähle <strong>„App installieren“</strong> — oder „Zum Startbildschirm hinzufügen“.
        </>
      ),
    },
    {
      glyph: <GlyphCheck />,
      text: (
        <>
          Bestätige mit <strong>„Installieren“</strong> — fertig. {BRAND.name} startet jetzt wie
          eine App.
        </>
      ),
    },
  ],
  mac: [
    {
      glyph: <GlyphMenuBars />,
      text: (
        <>
          Öffne oben in der Menüleiste <strong>„Ablage“</strong>.
        </>
      ),
    },
    {
      glyph: <GlyphPlusApp />,
      text: (
        <>
          Wähle <strong>„Zum Dock hinzufügen“</strong>.
        </>
      ),
    },
    {
      glyph: <GlyphCheck />,
      text: (
        <>
          Bestätige mit <strong>„Hinzufügen“</strong> — {BRAND.name} liegt dann in deinem Dock.
        </>
      ),
    },
  ],
};

export default function InstallGuide({
  open,
  onClose,
  platform,
}: {
  open: boolean;
  onClose: () => void;
  platform: GuidePlatform;
}) {
  const steps = STEPS[platform];
  return (
    <Sheet open={open} onClose={onClose} label={`${BRAND.name} als App installieren`}>
      <div className="flex items-center gap-3.5">
        <Image
          src="/icons/apple-touch-icon.png?v=101"
          alt=""
          width={52}
          height={52}
          className="rounded-[14px] ring-1 ring-line"
        />
        <div>
          {/* Wie LeadHeading, aber als Block: Am Rechner macht das Fenster aus der Überschrift sonst zwei Spalten (day.css, .sheet-title-up). */}
          <h2 className="lead-h lead-h-md" style={{ display: "block" }}>
            <span className="lead-h-strong">{BRAND.name} als App.</span>
            <span className="lead-h-soft"> {platform === "mac" ? "Liegt im Dock" : "Auf dem Home-Bildschirm"}, startet ohne Browser-Leiste.</span>
          </h2>
        </div>
      </div>

      <ol className="mt-6 flex flex-col gap-2.5">
        {steps.map((s, i) => (
          <li key={i} className="flex items-center gap-3.5 rounded-2xl bg-fill px-4 py-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-ink ring-1 ring-line">
              {s.glyph}
            </span>
            <span className="text-[15px] leading-snug">{s.text}</span>
          </li>
        ))}
      </ol>

      <div className="mt-6 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-full bg-ink py-3 text-[15px] font-semibold text-paper transition hover:opacity-90"
        >
          Verstanden
        </button>
        <Link prefetch={false}
          href="/app"
          onClick={onClose}
          className="w-full rounded-full py-2.5 text-center text-sm font-semibold text-soft transition hover:text-ink"
        >
          Stattdessen Web-App öffnen
        </Link>
      </div>
    </Sheet>
  );
}
