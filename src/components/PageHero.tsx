import type { ReactNode } from "react";

/**
 * Kopfkarte der Bereiche (Stefan, 15.12.2026): großes 3D-Zeichen, ein Satz, die
 * Haupttaste. Auch der leere Zustand: statt blasser Punkte steht da, was man tun kann.
 */
export default function PageHero({ icon, title, text, children, tone = "#c2581f" }: { icon: string; title: string; text?: string; children?: ReactNode; tone?: string }) {
  return (
    <section className="phero" style={{ ["--tone" as string]: tone }}>
      <div className="min-w-0 flex-1">
        <h3>{title}</h3>
        {text && <p>{text}</p>}
        {children && <div className="phero-do">{children}</div>}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/icons3d/${icon}.png`} alt="" aria-hidden />
    </section>
  );
}
