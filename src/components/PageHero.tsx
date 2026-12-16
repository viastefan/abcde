import type { ReactNode } from "react";
import DotShape from "./DotShape";
import DotsIcon from "./DotsIcon";

/**
 * Kopfkarte der Bereiche (Stefan, 15.12.2026): großes Zeichen aus Avens Punkten, ein Satz, die
 * Haupttaste. Auch der leere Zustand: statt blasser Punkte steht da, was man tun kann.
 */
export default function PageHero({ icon, title, text, children, tone = "#3a4a5c" }: { icon: string; title: string; text?: string; children?: ReactNode; tone?: string }) {
  return (
    <section className="phero" style={{ ["--tone" as string]: tone }}>
      <div className="min-w-0 flex-1">
        <h3>{title}</h3>
        {text && <p>{text}</p>}
        {children && <div className="phero-do">{children}</div>}
      </div>
      <span className="phero-dots" aria-hidden>{icon === "chat" || icon === "schluessel" ? <DotShape shape={icon} size={112} /> : <DotsIcon src={`/icons3d/${icon}.png`} size={112} grid={38} mono />}</span>
    </section>
  );
}
