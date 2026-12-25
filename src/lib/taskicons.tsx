import type { ReactNode } from "react";

/**
 * ZENTRALE ICON-BIBLIOTHEK von Stundello (Ausbau Stefan, 11.12.2026):
 * Alle Bereichs-, Kategorie- und Objekt-Icons der App leben hier —
 * ein Strich-Stil (24er-Raster, runde Enden), je Icon eine gedeckte
 * Eigenfarbe + Tönung. Jedes Bereichs-Label bekommt automatisch ein
 * passendes Icon (Stichwort-Heuristik unten); der Admin kann es im
 * Editor jederzeit ändern. Darstellung in der App als dezente Tags
 * mit Icon (components/AreaTag.tsx) — in Aufgaben, Rundgang und
 * Objekten überall dieselbe Sprache, hell/dunkel sauber.
 * (Eine ältere Sammlung im Myulo-/forma.si-Umfeld gab es nicht —
 * Festag besitzt nur zwei Marken-Icons; diese Bibliothek ist die
 * eine Quelle.)
 */
// Farben (13.12.2026): kein Grün, kein Orange, kein Braun — Blau, Violett,
// Rosé, Gelb und warmes Grau.
export type TaskIconDef = { key: string; label: string; color: string; node: ReactNode };

export const TASK_ICONS: TaskIconDef[] = [
  {
    key: "klo",
    label: "Klo",
    color: "#94887b",
    node: (
      <>
        <path d="M7 3.5h8V9H7z" />
        <path d="M7 9h10.5c0 3.9-2.4 5.8-5.9 6.5L10.4 20h7" />
      </>
    ),
  },
  {
    key: "waschbecken",
    label: "Waschbecken",
    color: "#746655",
    node: (
      <>
        <path d="M10 3.5V6a3 3 0 0 0 6 0" />
        <path d="M4 11.5h16c0 3.6-2.9 6-6.6 6h-2.8c-3.7 0-6.6-2.4-6.6-6z" />
        <path d="M9.5 20.5l.6-2.8M14.5 20.5l-.6-2.8" />
      </>
    ),
  },
  {
    key: "dusche",
    label: "Dusche / Bad",
    color: "#1a1916",
    node: (
      <>
        <path d="M4 3.5h8a5 5 0 0 1 5 5v.5" />
        <path d="M13.5 9h7l-1.2 3h-4.6z" />
        <path d="M8.5 14.5l-.9 1.8M13 14.5l-.9 1.8M17.5 14.5l-.9 1.8M10.8 18.5l-.9 1.8M15.3 18.5l-.9 1.8" />
      </>
    ),
  },
  {
    key: "spiegel",
    label: "Spiegel",
    color: "#6b6560",
    node: (
      <>
        <rect x="7" y="3" width="10" height="14" rx="5" />
        <path d="M12 17v2.5M8.5 20.5h7M10.2 7.2L8.8 11" />
      </>
    ),
  },
  {
    key: "fenster",
    label: "Fenster",
    color: "#6a5e50",
    node: (
      <>
        <rect x="4.5" y="3.5" width="15" height="14" rx="1" />
        <path d="M12 3.5v14M4.5 10.5h15M3 20.5h18" />
      </>
    ),
  },
  {
    key: "kueche",
    label: "Küche",
    color: "#C8467A",
    node: (
      <>
        <path d="M5 10.5h14l-1.1 8.2a2 2 0 0 1-2 1.8H8.1a2 2 0 0 1-2-1.8z" />
        <path d="M3.5 10.5h17M9.5 3.5c0 1.2-1.1 1.4-1.1 2.6M14.5 3.5c0 1.2-1.1 1.4-1.1 2.6" />
      </>
    ),
  },
  {
    key: "boden",
    label: "Boden",
    color: "#C99A06",
    node: (
      <>
        <path d="M15.5 3L9 13" />
        <path d="M9 13l-4.2 7.5M9 13l.8 7.8M9 13l4.8 6.8M6.3 15.6l5.4-2.8" />
      </>
    ),
  },
  {
    key: "muell",
    label: "Müll",
    color: "#7A736A",
    node: (
      <>
        <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10 11v5.5M14 11v5.5" />
      </>
    ),
  },
  {
    key: "bett",
    label: "Bett",
    color: "#979088",
    node: (
      <>
        <path d="M3 18.5V10M3 15.5h18v3M3 13.5h18" />
        <circle cx="6.8" cy="10.8" r="1.9" />
      </>
    ),
  },
  {
    key: "treppe",
    label: "Treppe / Flur",
    color: "#92908d",
    node: <path d="M3 20.5h4.2V16H12v-4.2h4.8V7.5H21" />,
  },
  {
    key: "buero",
    label: "Büro",
    color: "#797168",
    node: (
      <>
        <rect x="3.5" y="8" width="17" height="11.5" rx="2" />
        <path d="M9 8V6a3 3 0 0 1 6 0v2M3.5 13h17" />
      </>
    ),
  },
  {
    key: "auto",
    label: "Auto",
    color: "#B83A4B",
    node: (
      <>
        <path d="M4 16.5l1.6-6A2.5 2.5 0 0 1 8 8.7h8a2.5 2.5 0 0 1 2.4 1.8l1.6 6" />
        <path d="M3.5 16.5h17V19h-2.2M3.5 19H5.7" />
        <circle cx="7.5" cy="19" r="1.6" />
        <circle cx="16.5" cy="19" r="1.6" />
      </>
    ),
  },
  {
    key: "garten",
    label: "Garten",
    color: "#3a4a5c",
    node: (
      <>
        <path d="M5.5 18.5C5.5 10.5 11.5 4.8 19.5 4.8c0 7.8-5.3 13.7-14 13.7z" />
        <path d="M5.5 18.5c1.8-4.8 5-8.4 8.8-10.7" />
      </>
    ),
  },
  {
    key: "werkzeug",
    label: "Werkzeug / Reparatur",
    color: "#6B6660",
    node: (
      <path d="M14.5 6.5a4.2 4.2 0 0 1 5.6-4L17.5 5l1.3 2.7a4.2 4.2 0 0 1-5.5 5.3L7 19.3a2.05 2.05 0 0 1-2.9-2.9l6.3-6.3a4.2 4.2 0 0 1 4.1-3.6z" />
    ),
  },
  {
    key: "paket",
    label: "Paket / Lieferung",
    color: "#b84a72",
    node: (
      <>
        <path d="M3.5 7.8L12 4l8.5 3.8v8.4L12 20l-8.5-3.8z" />
        <path d="M3.5 7.8L12 11.6l8.5-3.8M12 11.6V20M8 5.9l8.5 3.8" />
      </>
    ),
  },
  {
    key: "einkauf",
    label: "Einkauf",
    color: "#94908b",
    node: (
      <>
        <path d="M3 4h2.4l2.3 11h10.4l2-8H7" />
        <circle cx="9.5" cy="19.5" r="1.4" />
        <circle cx="16.5" cy="19.5" r="1.4" />
      </>
    ),
  },
  {
    key: "staub",
    label: "Staub / Glanz",
    color: "#B8900A",
    node: (
      <>
        <path d="M11 4.5l1.5 4 4 1.5-4 1.5L11 15.5l-1.5-4-4-1.5 4-1.5z" />
        <path d="M18 15.5l.8 2.2 2.2.8-2.2.8L18 21.5l-.8-2.2-2.2-.8 2.2-.8z" />
      </>
    ),
  },
  {
    key: "wartezimmer",
    label: "Wartezimmer",
    color: "#79928a",
    node: (
      <>
        <path d="M6 11V7a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4" />
        <path d="M4 13a2 2 0 0 1 4 0v1h8v-1a2 2 0 0 1 4 0v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
        <path d="M6 20v1.5M18 20v1.5" />
      </>
    ),
  },
  {
    key: "empfang",
    label: "Empfang",
    color: "#a09c98",
    node: (
      <>
        <path d="M4 20h16" />
        <path d="M5 20v-6a7 7 0 0 1 14 0v6" />
        <path d="M12 7V5.5" />
        <circle cx="12" cy="4" r="1.1" />
        <path d="M2.5 20h19" />
      </>
    ),
  },
  {
    key: "treppenhaus",
    label: "Treppenhaus",
    color: "#908982",
    node: (
      <>
        <path d="M3 20h4v-4h4v-4h4V8h6" />
        <path d="M3 20h18" />
      </>
    ),
  },
  {
    key: "praxis",
    label: "Praxis",
    color: "#887c6f",
    node: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="4" />
        <path d="M12 8.5v7M8.5 12h7" />
      </>
    ),
  },
  {
    key: "lager",
    label: "Lager",
    color: "#A88A12",
    node: (
      <>
        <path d="M4 8l8-4 8 4v8l-8 4-8-4z" />
        <path d="M4 8l8 4 8-4M12 12v8" />
      </>
    ),
  },
  {
    key: "flur",
    label: "Flur",
    color: "#8A8178",
    node: (
      <>
        <path d="M5 21V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v17" />
        <path d="M3 21h18" />
        <circle cx="12.2" cy="12" r="0.6" fill="currentColor" />
        <path d="M15 21V8h3a1 1 0 0 1 1 1v12" />
      </>
    ),
  },
  {
    key: "standard",
    label: "Bereich",
    color: "#737373",
    node: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M8.5 12.5l2.5 2.5 4.5-5.5" />
      </>
    ),
  },
];


/** Gedeckte Eigenfarbe eines Bereichs-Icons (Farb-Lockerung 9. Dez. 2026). */
export function taskIconColor(key: string): string {
  return (TASK_ICONS.find((i) => i.key === key) || TASK_ICONS[TASK_ICONS.length - 1]).color;
}

/** Transparente Tönung der Bereichsfarbe (Chip-/Kreis-Hintergrund, ~12 %). */
export function taskIconTint(key: string): string {
  return `${taskIconColor(key)}1f`;
}

export const TASK_ICON_KEYS = TASK_ICONS.map((i) => i.key);

export function taskIconNode(key: string): ReactNode {
  return (TASK_ICONS.find((i) => i.key === key) || TASK_ICONS[TASK_ICONS.length - 1]).node;
}

export function taskIconLabel(key: string): string {
  return (TASK_ICONS.find((i) => i.key === key) || TASK_ICONS[TASK_ICONS.length - 1]).label;
}

/** Bereichs-Icon als SVG (Strich-Stil der App). */
export function TaskIcon({ icon, size = 22 }: { icon: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {taskIconNode(icon)}
    </svg>
  );
}

/** Stichwort-Heuristik: Bereichs-Bezeichnung → passendes Icon. */
const KEYWORDS: [RegExp, string][] = [
  [/wartezimmer|wartebereich|wartezone/, "wartezimmer"],
  [/empfang|rezeption|tresen|anmeldung/, "empfang"],
  [/treppenhaus|stiegenhaus/, "treppenhaus"],
  [/praxis|behandlung|therapie|arzt|sprechstunde/, "praxis"],
  [/lager|magazin|abstell|vorrats/, "lager"],
  [/flur|korridor|gang\b|diele/, "flur"],
  [/klo|wc|toilette/, "klo"],
  [/waschbecken|spülbecken|handwasch/, "waschbecken"],
  [/dusche|bad\b|badezimmer|wanne/, "dusche"],
  [/spiegel/, "spiegel"],
  [/fenster|glas|scheibe|schaufenster/, "fenster"],
  [/küche|kueche|herd|ofen|spüle|spuel/, "kueche"],
  [/bett/, "bett"],
  [/treppe|eingang|aufgang/, "treppe"],
  [/boden|wisch|saug|fegen|kehr/, "boden"],
  [/müll|muell|abfall|eimer|entsorg/, "muell"],
  [/staub|abstauben|polier/, "staub"],
  [/büro|buero|schreibtisch/, "buero"],
  [/auto|fahrzeug|garage|wagen/, "auto"],
  [/garten|rasen|hof|terrasse|pflanz|außen|aussen/, "garten"],
  [/repar|werkzeug|montage|schraub|defekt/, "werkzeug"],
  [/paket|liefer|versand|post/, "paket"],
  [/einkauf|besorg|markt/, "einkauf"],
];

export function suggestTaskIcon(label: string): string {
  const lower = ` ${label.toLowerCase()} `;
  for (const [re, key] of KEYWORDS) {
    if (re.test(lower)) return key;
  }
  return "standard";
}
