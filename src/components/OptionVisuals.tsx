"use client";

/**
 * Auswahl-Menüs mit Grafik (Stefan, 13.12.2026): Optionen wie das
 * Erscheinungsbild oder die Sprache zeigen nicht nur Text, sondern
 * eine kleine Vorschau — man sieht, was man wählt.
 */

import type { ReactNode } from "react";

/* ---------- Erscheinungsbild: Mini-Bildschirme ---------- */

type Pal = { bg: string; card: string; ink: string; soft: string; dot: string };
const LIGHT: Pal = { bg: "#fafafa", card: "#FFFFFF", ink: "#0a3227", soft: "#DDDDDD", dot: "#0a3227" };
const DARK: Pal = { bg: "#020b09", card: "#102620", ink: "#eef3f5", soft: "#33574d", dot: "#eef3f5" };

function Screen({ pal }: { pal: Pal }) {
  return (
    <g>
      <rect x="0" y="0" width="96" height="120" fill={pal.bg} />
      <circle cx="14" cy="14" r="5" fill={pal.soft} />
      <rect x="24" y="11" width="34" height="6" rx="3" fill={pal.ink} opacity="0.85" />
      <rect x="10" y="28" width="76" height="40" rx="10" fill={pal.card} />
      <rect x="18" y="36" width="36" height="9" rx="3" fill={pal.ink} />
      <rect x="18" y="50" width="24" height="5" rx="2.5" fill={pal.soft} />
      <circle cx="72" cy="48" r="8" fill={pal.ink} />
      <rect x="10" y="76" width="76" height="16" rx="8" fill={pal.card} />
      <circle cx="20" cy="84" r="3" fill={pal.dot} />
      <rect x="28" y="82" width="34" height="4" rx="2" fill={pal.soft} />
      <rect x="10" y="98" width="76" height="16" rx="8" fill={pal.card} />
      <rect x="18" y="104" width="44" height="4" rx="2" fill={pal.soft} />
    </g>
  );
}

export function ThemePreview({ mode }: { mode: "hell" | "dunkel" | "system" }) {
  const id = `tp-clip-${mode}`;
  return (
    <svg viewBox="0 0 96 120" className="block h-auto w-full" aria-hidden>
      <defs>
        <clipPath id={id}>
          <rect x="0" y="0" width="96" height="120" rx="14" />
        </clipPath>
        <clipPath id={`${id}-half`}>
          <path d="M96 0 L96 120 L0 120 Z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        {mode === "dunkel" ? <Screen pal={DARK} /> : <Screen pal={LIGHT} />}
        {mode === "system" && (
          <g clipPath={`url(#${id}-half)`}>
            <Screen pal={DARK} />
          </g>
        )}
      </g>
    </svg>
  );
}

/** Drei Kacheln nebeneinander, die gewählte mit Ring und Haken. */
export function ChoiceTiles<T extends string>({
  options,
  value,
  onChange,
  activeLabel,
}: {
  options: { id: T; label: string; visual: ReactNode }[];
  value: T;
  onChange: (id: T) => void;
  activeLabel: string;
}) {
  return (
    <div className="grid grid-cols-3 gap-3">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => onChange(o.id)}
            aria-pressed={on}
            className="opt-tile group flex flex-col items-center gap-2.5 text-center"
          >
            <span className={`opt-tile-frame relative block w-full rounded-[18px] p-1.5 ${on ? "is-on" : ""}`}>
              {o.visual}
              {on && (
                <span className="opt-check absolute bottom-2.5 right-2.5 grid h-6 w-6 place-items-center rounded-full bg-primary text-white" aria-label={activeLabel}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M4 12.5l5 5L20 6.5" />
                  </svg>
                </span>
              )}
            </span>
            <span className={`text-[15px] tracking-tight ${on ? "font-bold" : "font-semibold text-soft"}`}>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Sprache: runde Flaggen ---------- */

export function LangFlag({ lang, size = 36 }: { lang: string; size?: number }) {
  const id = `lf-${lang}`;
  let body: ReactNode;
  if (lang === "de") {
    body = (
      <>
        <rect width="36" height="12" fill="#1B1B1B" />
        <rect y="12" width="36" height="12" fill="#DD2B1F" />
        <rect y="24" width="36" height="12" fill="#F5C518" />
      </>
    );
  } else if (lang === "pl") {
    body = (
      <>
        <rect width="36" height="18" fill="#f4f8fa" />
        <rect y="18" width="36" height="18" fill="#DC143C" />
      </>
    );
  } else if (lang === "ru") {
    body = (
      <>
        <rect width="36" height="12" fill="#f4f8fa" />
        <rect y="12" width="36" height="12" fill="#86796a" />
        <rect y="24" width="36" height="12" fill="#D52B1E" />
      </>
    );
  } else {
    // Englisch: vereinfachtes Union-Jack-Motiv.
    body = (
      <>
        <rect width="36" height="36" fill="#60584e" />
        <path d="M0 0L36 36M36 0L0 36" stroke="#f4f8fa" strokeWidth="7" />
        <path d="M0 0L36 36M36 0L0 36" stroke="#D52B1E" strokeWidth="2.5" />
        <path d="M18 0V36M0 18H36" stroke="#f4f8fa" strokeWidth="10" />
        <path d="M18 0V36M0 18H36" stroke="#D52B1E" strokeWidth="5.5" />
      </>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" className="shrink-0" aria-hidden>
      <defs>
        <clipPath id={id}>
          <circle cx="18" cy="18" r="18" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>{body}</g>
      <circle cx="18" cy="18" r="17.5" fill="none" stroke="rgba(140,135,125,.35)" />
    </svg>
  );
}

/** Ein Satz in der jeweiligen Sprache — zeigt, wie es aussieht. */
export const LANG_SAMPLE: Record<string, string> = {
  de: "Guten Tag",
  en: "Good day",
  pl: "Dzień dobry",
  ru: "Добрый день",
};
