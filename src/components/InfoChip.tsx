"use client";

import type { ReactNode } from "react";

/**
 * Farbiger Info-Chip mit Icon (Team-Paket, 13.12.2026) — dieselbe
 * Chip-Sprache wie in der Aufgaben-Detailseite (TaskDetail): getönte
 * Fläche, Icon in der Ton-Farbe, Text in Tinte, mind. 14,5 px, halbfett.
 * Eine Stelle für laufende Schicht (Home-Karte, Uhr-Ansicht) und die
 * Team-Live-Tafel, damit „Beginn", „Dauer", „Pause", „Objekt" überall
 * gleich aussehen.
 *
 * Töne laufen über color-mix auf den Farbsystem-Variablen — dadurch
 * stimmen sie in Hell und Dunkel ohne eigene Werte.
 */
export type ChipTone = "live" | "pause" | "primary" | "neutral";

const TONE: Record<ChipTone, { bg: string; fg: string }> = {
  live: { bg: "color-mix(in srgb, var(--color-live) 15%, transparent)", fg: "var(--color-live)" },
  pause: { bg: "color-mix(in srgb, var(--color-pause) 17%, transparent)", fg: "var(--color-pause)" },
  primary: { bg: "color-mix(in srgb, var(--color-primary) 12%, transparent)", fg: "var(--color-primary)" },
  neutral: { bg: "var(--color-fill)", fg: "var(--color-soft, currentColor)" },
};

export default function InfoChip({
  tone = "neutral",
  icon,
  children,
  title,
  className = "",
}: {
  tone?: ChipTone;
  icon?: ReactNode;
  children: ReactNode;
  title?: string;
  className?: string;
}) {
  const t = TONE[tone];
  return (
    <span
      title={title}
      className={`inline-flex h-9 max-w-full items-center gap-2 rounded-full pl-2.5 pr-3.5 text-[14.5px] font-semibold tabular-nums tracking-tight text-ink ${className}`}
      style={{ backgroundColor: t.bg }}
    >
      {icon && (
        <span style={{ color: t.fg }} className="flex shrink-0" aria-hidden>
          {icon}
        </span>
      )}
      <span className="min-w-0 truncate">{children}</span>
    </span>
  );
}

function Svg({ children, fill = false }: { children: ReactNode; fill?: boolean }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill={fill ? "currentColor" : "none"}
      stroke={fill ? "none" : "currentColor"}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

/** Kleine Icon-Familie für die Chips (Linie wie in TaskDetail). */
export const ChipIcon = {
  play: (
    <Svg fill>
      <path d="M8 5.5v13a1 1 0 0 0 1.52.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 8 5.5Z" />
    </Svg>
  ),
  clock: (
    <Svg>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </Svg>
  ),
  pause: (
    <Svg fill>
      <rect x="6" y="5" width="4" height="14" rx="1.4" />
      <rect x="14" y="5" width="4" height="14" rx="1.4" />
    </Svg>
  ),
  coffee: (
    <Svg>
      <path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V9Z" />
      <path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16" />
      <path d="M8.5 3.5v2M12 3.5v2" />
    </Svg>
  ),
  pin: (
    <Svg>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.3" />
    </Svg>
  ),
  building: (
    <Svg>
      <path d="M4.5 20.5V6.5l7-3 7 3v14" />
      <path d="M3 20.5h18M9 9h.01M15 9h.01M9 13h.01M15 13h.01M10.5 20.5v-3.5h3v3.5" />
    </Svg>
  ),
  calendar: (
    <Svg>
      <rect x="4" y="5.5" width="16" height="14" rx="3" />
      <path d="M8 3.5v4M16 3.5v4M4 10h16" />
    </Svg>
  ),
  moon: (
    <Svg>
      <path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z" />
    </Svg>
  ),
  check: (
    <Svg>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 12.5l2.5 2.5 4.5-5.5" />
    </Svg>
  ),
  dot: <span className="block h-2.5 w-2.5 rounded-full" style={{ background: "currentColor" }} />,
};
