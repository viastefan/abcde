"use client";

import { BRAND } from "@/lib/brand";
import Iris from "./Iris";

/**
 * Produkt-Logo (NEUE Entscheidung Stefan, 11. Dez. 2026, 16:39 Uhr —
 * ersetzt die Wortmarken-allein-Regel von 13:56 Uhr und das „S"-Icon
 * von 15:45 Uhr): Das Zeichen ist die IRIS — die Punkte-Kugel steht
 * neben der Wortmarke „Schifta" (Manrope). Die Logo-Fassung bleibt
 * MINIMAL (reduzierte Punktmenge, ruhige Form), aber die Punkte sind
 * STARK: sattes Schifta-Blau vorne, Violett hinten, volle Sichtbarkeit.
 * In der App lebt dieselbe Iris zusätzlich animiert (Iris.tsx);
 * Favicon/PWA-Icons tragen dieselbe statische Kugel (scripts/
 * gen-pwa-icons.mjs). `tone="light"` = weiße Wortmarke + hellere
 * Kugel-Rückseite für dunkle Flächen.
 */
const ANIM_CSS = `
@keyframes wortmarke-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
.wortmarke-in { animation: wortmarke-in 0.55s cubic-bezier(0.22, 1, 0.36, 1) both; }
@media (prefers-reduced-motion: reduce) { .wortmarke-in { animation: none; } }
`;

/** Fibonacci-Kugel wie im Original — statisch, Ruhezustand.
    FEINERE Punkte (Stefan, 19:21 Uhr): 140 Punkte mit Radius
    1.15 + f·1.25 statt 96 mit 2.1 + f·2.3 — die Kugel wirkt jetzt
    wie ein feines Punkte-Raster statt wie dicke Tropfen. Die
    Icon-Dateien (favicon/PWA) tragen dieselbe Geometrie. */
function irisCircles(light: boolean) {
  const N = 140;
  const GA = Math.PI * (3 - Math.sqrt(5));
  const yaw = 0.55;
  const pitch = 0.42;
  const front: [number, number, number] = [37, 69, 211]; // #2545D3
  const back: [number, number, number] = light ? [196, 181, 240] : [119, 99, 180];
  const out: React.ReactNode[] = [];
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = GA * i;
    const x = Math.cos(th) * r;
    const z = Math.sin(th) * r;
    const x1 = x * Math.cos(yaw) + z * Math.sin(yaw);
    const z1 = -x * Math.sin(yaw) + z * Math.cos(yaw);
    const y2 = y * Math.cos(pitch) - z1 * Math.sin(pitch);
    const z2 = y * Math.sin(pitch) + z1 * Math.cos(pitch);
    const f = (z2 + 1) / 2;
    const cr = Math.round(back[0] + (front[0] - back[0]) * f);
    const cg = Math.round(back[1] + (front[1] - back[1]) * f);
    const cb = Math.round(back[2] + (front[2] - back[2]) * f);
    out.push(
      <circle
        key={i}
        cx={(50 + x1 * 40).toFixed(1)}
        cy={(50 - y2 * 40).toFixed(1)}
        r={(1.15 + f * 1.25).toFixed(2)}
        fill={`rgb(${cr},${cg},${cb})`}
        fillOpacity={(0.55 + f * 0.45).toFixed(2)}
      />,
    );
  }
  return out;
}

export function IrisMark({ size = 32, light = false }: { size?: number; light?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className="shrink-0">
      {irisCircles(light)}
    </svg>
  );
}

/**
 * Ton-in-Ton-Variante (Ladescreen, Stefan, 22:55 Uhr): dieselbe
 * Iris-Geometrie, aber ALLE Punkte in currentColor mit feiner
 * Tiefen-Staffelung über die Deckkraft — KEIN Blau, nur dezent im
 * Hintergrund eingebettet (Farbe kommt vom Elternelement/Text).
 */
export function IrisMarkTon({ size = 32 }: { size?: number }) {
  const N = 140;
  const GA = Math.PI * (3 - Math.sqrt(5));
  const yaw = 0.55;
  const pitch = 0.42;
  const out: React.ReactNode[] = [];
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = GA * i;
    const x = Math.cos(th) * r;
    const z = Math.sin(th) * r;
    const x1 = x * Math.cos(yaw) + z * Math.sin(yaw);
    const z1 = -x * Math.sin(yaw) + z * Math.cos(yaw);
    const y2 = y * Math.cos(pitch) - z1 * Math.sin(pitch);
    const z2 = y * Math.sin(pitch) + z1 * Math.cos(pitch);
    const f = (z2 + 1) / 2;
    out.push(
      <circle
        key={i}
        cx={(50 + x1 * 40).toFixed(1)}
        cy={(50 - y2 * 40).toFixed(1)}
        r={(1.15 + f * 1.25).toFixed(2)}
        fill="currentColor"
        fillOpacity={(0.05 + f * 0.11).toFixed(2)}
      />,
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className="shrink-0">
      {out}
    </svg>
  );
}

export default function Logo({
  size = 32,
  tone = "dark",
  variant = "strong",
  animated = false,
  live = false,
  className = "",
}: {
  size?: number;
  tone?: "dark" | "light";
  variant?: "strong" | "subtle";
  animated?: boolean;
  /** Lebendige Iris als ruhige Canvas-Animation statt Standbild
   *  (Website-Header, Stefan 16:41 Uhr; reduced-motion = Standbild
   *  über die Iris-eigene Logik). */
  live?: boolean;
  className?: string;
}) {
  const color =
    tone === "dark"
      ? variant === "subtle"
        ? "var(--color-faint)"
        : "var(--color-ink)"
      : variant === "subtle"
        ? "rgba(255,255,255,0.65)"
        : "#ffffff";
  const fontSize = Math.round(size * 0.62);
  return (
    <span
      role="img"
      aria-label={BRAND.name}
      className={`${animated ? "wortmarke-in " : ""}inline-flex select-none items-center gap-[0.32em] font-bold leading-none tracking-tight ${className}`}
      style={{ fontSize, color }}
    >
      {animated && <style>{ANIM_CSS}</style>}
      {live ? (
        <span className="grid shrink-0 place-items-center" style={{ width: Math.round(fontSize * 1.5), height: Math.round(fontSize * 1.5) }}>
          <Iris state="idle" tone={tone === "light" ? "weiss" : "blau"} size={Math.round(fontSize * 1.5)} />
        </span>
      ) : (
        <IrisMark size={Math.round(fontSize * 1.5)} light={tone === "light"} />
      )}
      {BRAND.name}
    </span>
  );
}
