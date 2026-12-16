import type { CSSProperties } from "react";
import { AvatarFace } from "./Avatar";

type Mate = { name: string; email: string; avatarUrl?: string };

/**
 * Gruppenbild im Chat (Stefan, 16.12.2026, 14:45 Uhr), gleich wie `TeamSwarm.swift`:
 * allein steht ein Gesicht groß da, bis vier rücken eng zusammen und drehen sich ruhig,
 * ab fünf strömen die Gesichter aus der Mitte nach außen, angeordnet wie die Kugel der Website.
 */
export default function TeamSwarm({ people, size }: { people: Mate[]; size: number }) {
  const faces = people.slice(0, 12);
  const n = faces.length;
  if (n <= 1) return <AvatarFace name={faces[0]?.name || "?"} email={faces[0]?.email} avatarUrl={faces[0]?.avatarUrl} size={size} />;
  const flow = n >= 5;
  const d = Math.round(size * (flow ? 0.46 : n === 2 ? 0.6 : n === 3 ? 0.53 : 0.48));
  return (
    <span className={`swarm ${flow ? "is-flow" : ""}`} style={{ width: size, height: size, "--t": `${n * 1.5}s` } as CSSProperties} aria-hidden>
      {faces.map((m, i) => {
        const a = flow ? i * 2.399963 : (i / n) * 2 * Math.PI - Math.PI * 0.75;
        const r = flow ? size * 0.4 : (size - d) / 2;
        return (
          <i key={m.email} style={{ width: d, height: d, margin: -d / 2, zIndex: n - i, "--x": `${(Math.cos(a) * r).toFixed(1)}px`, "--y": `${(Math.sin(a) * r).toFixed(1)}px`, animationDelay: flow ? `${(-i * 1.5).toFixed(1)}s` : undefined } as CSSProperties}>
            <b><AvatarFace name={d < 34 && !m.avatarUrl ? m.name.slice(0, 1) : m.name} email={m.email} avatarUrl={m.avatarUrl} size={d} /></b>
          </i>
        );
      })}
    </span>
  );
}
