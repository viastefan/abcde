import type { Shift } from "@/lib/types";

/**
 * Schicht-Zeichen (Stefan, 14.12.2026): kein Container mehr, das
 * Motiv liegt frei auf der Fläche, Duoton in der Primärfarbe (Fläche
 * leise getönt, Linie kräftig). Das Motiv folgt der Tageszeit des
 * Starts, damit nicht jede Schicht gleich aussieht.
 */
export type ShiftPart = "nacht" | "frueh" | "tag" | "spaet";

export function shiftPart(iso: string): ShiftPart {
  const h = new Date(iso).getHours();
  if (h < 5 || h >= 22) return "nacht";
  if (h < 11) return "frueh";
  if (h < 17) return "tag";
  return "spaet";
}

const NAMES: Record<ShiftPart, string> = { nacht: "Nachtschicht", frueh: "Frühschicht", tag: "Tagschicht", spaet: "Spätschicht" };

/** Titel einer Schicht: Ort/Kunde, sonst der Teil des Tages. */
export function shiftTitle(s: Pick<Shift, "label" | "startAt">): string {
  return s.label?.trim() || NAMES[shiftPart(s.startAt)];
}

export default function ShiftGlyph({ part, size = 36, className = "" }: { part: ShiftPart; size?: number; className?: string }) {
  const fill = "color-mix(in srgb, var(--color-primary) 22%, transparent)";
  const common = { stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden className={`shrink-0 text-primary ${className}`}>
      {part === "nacht" && (
        <>
          <path d="M21.5 22.8A10 10 0 0 1 12.2 6.5a10 10 0 1 0 13.3 13.3 10 10 0 0 1-4 3Z" fill={fill} {...common} />
          <path d="M23 5.5v3M21.5 7h3M26.5 12v2M25.5 13h2" {...common} />
        </>
      )}
      {part === "frueh" && (
        <>
          <path d="M8 22a8 8 0 0 1 16 0Z" fill={fill} {...common} />
          <path d="M4 26h24M16 6.5v3.5M7.2 11.2l2.4 2.4M24.8 11.2l-2.4 2.4M3.5 19h3M25.5 19h3" {...common} />
        </>
      )}
      {part === "tag" && (
        <>
          <circle cx="16" cy="16" r="6.2" fill={fill} {...common} />
          <path d="M16 3.5v3M16 25.5v3M3.5 16h3M25.5 16h3M7.2 7.2l2.1 2.1M22.7 22.7l2.1 2.1M7.2 24.8l2.1-2.1M22.7 9.3l2.1-2.1" {...common} />
        </>
      )}
      {part === "spaet" && (
        <>
          <path d="M9.5 20.5a6.5 6.5 0 0 1 13 0Z" fill={fill} {...common} />
          <path d="M4 20.5h24M8 25h16M12 28.5h8M16 8v3M8.6 11.6l2 2M23.4 11.6l-2 2" {...common} />
        </>
      )}
    </svg>
  );
}
