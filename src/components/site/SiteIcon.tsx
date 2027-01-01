/**
 * Zeichen der Website (Stefan, 26.12.2026: „alle Icons besser, neuer, wie bei Unternehmen"): dieselbe Machart wie die
 * Unikat-Formen dort. Kräftige Linie im weichen Verlauf, dahinter eine leise Fläche derselben Farbe, etwas Korn.
 * Keine graue Kachel mehr drumherum. „nello" zeigt immer die echte Nello-Figur. Linien aus Tabler Icons (MIT).
 */
import { useId } from "react";
import Iris from "@/components/Iris";

const Z: Record<string, { t: string; d: string[] }> = {
  "stimme": {"t": "blau", "d": ["M4 10v4", "M8 7v10", "M12 4v16", "M16 7v10", "M20 10v4"]},
  "brief": {"t": "blau", "d": ["M3 7a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-10", "M3 7l9 6l9 -6"]},
  "postfach": {"t": "blau", "d": ["M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z", "M4 13h3l3 3h4l3 -3h3"]},
  "karte": {"t": "blau", "d": ["M3 7l6 -3l6 3l6 -3v13l-6 3l-6 -3l-6 3v-13", "M9 4v13", "M15 7v13"]},
  "bezahlkarte": {"t": "blau", "d": ["M3 8a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3z", "M3 10h18", "M7 15h.01", "M11 15h2"]},
  "aufgaben": {"t": "gruen", "d": ["M9.615 20h-2.615a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v8", "M14 19l2 2l4 -4", "M9 8h4", "M9 12h2"]}, "uhr": {"t": "blau", "d": ["M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0", "M12 7v5l3 3"]}, "team": {"t": "violett", "d": ["M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0", "M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2", "M16 3.13a4 4 0 0 1 0 7.75", "M21 21v-2a4 4 0 0 0 -3 -3.85"]}, "rundgang": {"t": "stahl", "d": ["M3 19a2 2 0 1 0 4 0a2 2 0 0 0 -4 0", "M19 7a2 2 0 1 0 0 -4a2 2 0 0 0 0 4", "M11 19h5.5a3.5 3.5 0 0 0 0 -7h-8a3.5 3.5 0 0 1 0 -7h4.5"]}, "objekte": {"t": "blau", "d": ["M3 21l18 0", "M5 21v-14l8 -4v18", "M19 21v-10l-6 -4", "M9 9l0 .01", "M9 12l0 .01", "M9 15l0 .01", "M9 18l0 .01"]}, "vertrag": {"t": "stahl", "d": ["M14 3v4a1 1 0 0 0 1 1h4", "M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2", "M9 9l1 0", "M9 13l6 0", "M9 17l6 0"]}, "sanduhr": {"t": "bernstein", "d": ["M6.5 7h11", "M6.5 17h11", "M6 20v-2a6 6 0 1 1 12 0v2a1 1 0 0 1 -1 1h-10a1 1 0 0 1 -1 -1", "M6 4v2a6 6 0 1 0 12 0v-2a1 1 0 0 0 -1 -1h-10a1 1 0 0 0 -1 1"]}, "rechnung": {"t": "bernstein", "d": ["M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16l-3 -2l-2 2l-2 -2l-2 2l-2 -2l-3 2m4 -14h6m-6 4h6m-2 4h2"]}, "preise": {"t": "bernstein", "d": ["M6.5 7.5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0", "M3 6v5.172a2 2 0 0 0 .586 1.414l7.71 7.71a2.41 2.41 0 0 0 3.408 0l5.592 -5.592a2.41 2.41 0 0 0 0 -3.408l-7.71 -7.71a2 2 0 0 0 -1.414 -.586h-5.172a3 3 0 0 0 -3 3"]}, "kontrolle": {"t": "gruen", "d": ["M11.46 20.846a12 12 0 0 1 -7.96 -14.846a12 12 0 0 0 8.5 -3a12 12 0 0 0 8.5 3a12 12 0 0 1 -.09 7.06", "M15 19l2 2l4 -4"]}, "kalender": {"t": "blau", "d": ["M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12", "M16 3v4", "M8 3v4", "M4 11h16"]}, "chat": {"t": "violett", "d": ["M3 20l1.3 -3.9c-2.324 -3.437 -1.426 -7.872 2.1 -10.374c3.526 -2.501 8.59 -2.296 11.845 .48c3.255 2.777 3.695 7.266 1.029 10.501c-2.666 3.235 -7.615 4.215 -11.574 2.293l-4.7 1"]}, "wunsch": {"t": "violett", "d": ["M3 12h1m8 -9v1m8 8h1m-15.4 -6.4l.7 .7m12.1 -.7l-.7 .7", "M9 16a5 5 0 1 1 6 0a3.5 3.5 0 0 0 -1 3a2 2 0 0 1 -4 0a3.5 3.5 0 0 0 -1 -3", "M9.7 17l4.6 0"]}, "wischmop": {"t": "gruen", "d": ["M5 16l1.465 1.638a2 2 0 1 1 -3.015 .099l1.55 -1.737", "M13.737 9.737c2.299 -2.3 3.23 -5.095 2.081 -6.245c-1.15 -1.15 -3.945 -.217 -6.244 2.082c-2.3 2.299 -3.231 5.095 -2.082 6.244c1.15 1.15 3.946 .218 6.245 -2.081", "M7.492 11.818c.362 .362 .768 .676 1.208 .934l6.895 4.047c1.078 .557 2.255 -.075 3.692 -1.512c1.437 -1.437 2.07 -2.614 1.512 -3.692c-.372 -.718 -1.72 -3.017 -4.047 -6.895a6.015 6.015 0 0 0 -.934 -1.208"]}, "pokal": {"t": "bernstein", "d": ["M8 21l8 0", "M12 17l0 4", "M7 4l10 0", "M17 4v8a5 5 0 0 1 -10 0v-8", "M3 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0", "M17 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"]}, "geld": {"t": "bernstein", "d": ["M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0", "M14.401 8c-.669 -.628 -1.5 -1 -2.401 -1c-2.21 0 -4 2.239 -4 5s1.79 5 4 5c.9 0 1.731 -.372 2.4 -1", "M7 10.5h4", "M7 13.5h4"]}, "schluessel": {"t": "stahl", "d": ["M16.555 3.843l3.602 3.602a2.877 2.877 0 0 1 0 4.069l-2.643 2.643a2.877 2.877 0 0 1 -4.069 0l-.301 -.301l-6.558 6.558a2 2 0 0 1 -1.239 .578l-.175 .008h-1.172a1 1 0 0 1 -.993 -.883l-.007 -.117v-1.172a2 2 0 0 1 .467 -1.284l.119 -.13l.414 -.414h2v-2h2v-2l2.144 -2.144l-.301 -.301a2.877 2.877 0 0 1 0 -4.069l2.643 -2.643a2.877 2.877 0 0 1 4.069 0", "M15 9h.01"]}, "dokumente": {"t": "stahl", "d": ["M15 3v4a1 1 0 0 0 1 1h4", "M18 17h-7a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2h4l5 5v7a2 2 0 0 1 -2 2", "M16 17v2a2 2 0 0 1 -2 2h-7a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2h2"]}, "zauber": {"t": "violett", "d": ["M13 3l0 7l6 0l-8 11l0 -7l-6 0l8 -11"]}, "home": {"t": "blau", "d": ["M5 12l-2 0l9 -9l9 9l-2 0", "M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-7", "M9 21v-6a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v6"]}, "glocke": {"t": "rose", "d": ["M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6", "M9 17v1a3 3 0 0 0 6 0v-1"]}, "krank": {"t": "rose", "d": ["M19 5a2.828 2.828 0 0 1 0 4l-8 8h-4v-4l8 -8a2.828 2.828 0 0 1 4 0", "M16 7l-1.5 -1.5", "M13 10l-1.5 -1.5", "M10 13l-1.5 -1.5", "M7 17l-3 3"]}, "putzmittel": {"t": "gruen", "d": ["M4 12a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2v7a2 2 0 0 1 -2 2h-4a2 2 0 0 1 -2 -2l0 -7", "M6 10v-4a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v4", "M15 7h.01", "M18 9h.01", "M18 5h.01", "M21 3h.01", "M21 7h.01", "M21 11h.01", "M10 7h1"]}, "formular": {"t": "stahl", "d": ["M12 3a3 3 0 0 0 -3 3v12a3 3 0 0 0 3 3", "M6 3a3 3 0 0 1 3 3v12a3 3 0 0 1 -3 3", "M13 7h7a1 1 0 0 1 1 1v8a1 1 0 0 1 -1 1h-7", "M5 7h-1a1 1 0 0 0 -1 1v8a1 1 0 0 0 1 1h1", "M17 12h.01", "M13 12h.01"]}, "freigabe": {"t": "gruen", "d": ["M7 11v8a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1v-7a1 1 0 0 1 1 -1h3a4 4 0 0 0 4 -4v-1a2 2 0 0 1 4 0v5h3a2 2 0 0 1 2 2l-1 5a2 3 0 0 1 -2 2h-7a3 3 0 0 1 -3 -3"]}, "geraet": {"t": "blau", "d": ["M6 5a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2v-14", "M11 4h2", "M12 17v.01"]}, "einstellungen": {"t": "stahl", "d": ["M10.325 4.317c.426 -1.756 2.924 -1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543 -.94 3.31 .826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756 .426 1.756 2.924 0 3.35a1.724 1.724 0 0 0 -1.066 2.573c.94 1.543 -.826 3.31 -2.37 2.37a1.724 1.724 0 0 0 -2.572 1.065c-.426 1.756 -2.924 1.756 -3.35 0a1.724 1.724 0 0 0 -2.573 -1.066c-1.543 .94 -3.31 -.826 -2.37 -2.37a1.724 1.724 0 0 0 -1.065 -2.572c-1.756 -.426 -1.756 -2.924 0 -3.35a1.724 1.724 0 0 0 1.066 -2.573c-.94 -1.543 .826 -3.31 2.37 -2.37c1 .608 2.296 .07 2.572 -1.065", "M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0"]}, "beanstandung": {"t": "rose", "d": ["M12 9v4", "M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0", "M12 16h.01"]}, "rolle-betrieb": {"t": "blau", "d": ["M3 21l18 0", "M3 7v1a3 3 0 0 0 6 0v-1m0 1a3 3 0 0 0 6 0v-1m0 1a3 3 0 0 0 6 0v-1h-18l2 -4h14l2 4", "M5 21l0 -10.15", "M19 21l0 -10.15", "M9 21v-4a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v4"]}, "rolle-frei": {"t": "gruen", "d": ["M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0", "M6 21v-2a4 4 0 0 1 4 -4h4", "M15 19l2 2l4 -4"]}, "rolle-team": {"t": "violett", "d": ["M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0", "M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2", "M16 3.13a4 4 0 0 1 0 7.75", "M21 21v-2a4 4 0 0 0 -3 -3.85"]}, "standort": {"t": "blau", "d": ["M9 11a3 3 0 1 0 6 0a3 3 0 0 0 -6 0", "M17.657 16.657l-4.243 4.243a2 2 0 0 1 -2.827 0l-4.244 -4.243a8 8 0 1 1 11.314 0"]}, "schloss": {"t": "stahl", "d": ["M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-6", "M11 16a1 1 0 1 0 2 0a1 1 0 0 0 -2 0", "M8 11v-4a4 4 0 1 1 8 0v4"]}, "daten": {"t": "stahl", "d": ["M4 6a8 3 0 1 0 16 0a8 3 0 1 0 -16 0", "M4 6v6a8 3 0 0 0 16 0v-6", "M4 12v6a8 3 0 0 0 16 0v-6"]}, "wechsel": {"t": "violett", "d": ["M7 10h14l-4 -4", "M17 14h-14l4 4"]}, "foto": {"t": "stahl", "d": ["M5 7h1a2 2 0 0 0 2 -2a1 1 0 0 1 1 -1h6a1 1 0 0 1 1 1a2 2 0 0 0 2 2h1a2 2 0 0 1 2 2v9a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-9a2 2 0 0 1 2 -2", "M9 13a3 3 0 1 0 6 0a3 3 0 0 0 -6 0"]}};

/** Verläufe je Ton, gedeckt und aus derselben Familie wie Unikat.tsx. */
const TON: Record<string, [string, string, string]> = {
  blau: ["#9fc9f7", "#4b9bf0", "#59a3f1"],
  stahl: ["#b7b4a7", "#7b7c7d", "#539ff1"],
  gruen: ["#b9c79a", "#6f9a8c", "#5aa3f1"],
  violett: ["#c9a7dc", "#77b6f8", "#5da5f1"],
  bernstein: ["#f0b89a", "#c59ad6", "#4c9cf0"],
  rose: ["#f0b89a", "#d58ba6", "#77b6f8"],
};

/** Dieselben Verläufe in Nellos Seidenfarben (Probe auf /neu). */
const SEIDE: Record<string, [string, string, string]> = {
  blau: ["#8fd0ff", "#4b9bf0", "#2a55c8"], stahl: ["#5b8df0", "#2a55c8", "#1c3a94"], gruen: ["#7cc4ff", "#3f86ea", "#2f62d6"],
  violett: ["#fbb4dd", "#c79af0", "#6f8df0"], bernstein: ["#7cc4ff", "#5a86ee", "#c79af0"], rose: ["#fbb4dd", "#ee8cc6", "#8f8df0"],
};

export default function SiteIcon({ name, size = 44, className = "", seide = false, flach = false }: { name: string; size?: number; className?: string; seide?: boolean; /** nur die Linie, eine Farbe (currentColor), ohne Verlauf und Korn: neues Design (Stefan, 31.12.2026) */ flach?: boolean }) {
  const g = `si${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  if (name === "nello") return <span className={`si si-nello ${className}`} style={{ width: size, height: size }} aria-hidden><Iris size={size} tone="blau" still /></span>;
  const z = Z[name] ?? Z.home;
  if (flach) return <span className={`si si-flach ${className}`} style={{ width: size, height: size }} aria-hidden><svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">{z.d.map((d, i) => <path key={i} d={d} />)}</svg></span>;
  const [a, b, c] = (seide ? SEIDE : TON)[z.t] ?? TON.blau;
  const s = Math.round(size * 0.8);
  return (
    <span className={`si ${className}`} style={{ width: size, height: size }} aria-hidden>
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <defs>
          <linearGradient id={g} x1="3" y1="2" x2="21" y2="22" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor={a} /><stop offset=".5" stopColor={b} /><stop offset="1" stopColor={c} /></linearGradient>
          <filter id={`${g}-k`} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="2" seed="7" result="n" />
            <feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .5 -.14" result="k" />
            <feComposite in="k" in2="SourceGraphic" operator="in" result="kk" />
            <feMerge><feMergeNode in="SourceGraphic" /><feMergeNode in="kk" /></feMerge>
          </filter>
        </defs>
        <g filter={`url(#${g}-k)`}>
          <g fill={`url(#${g})`} opacity=".2">{z.d.map((d, i) => <path key={i} d={d} />)}</g>
          <g stroke={`url(#${g})`} strokeWidth={2.1}>{z.d.map((d, i) => <path key={i} d={d} />)}</g>
        </g>
      </svg>
    </span>
  );
}
