import type { ReactNode } from "react";

/**
 * Kopfkarte der Bereiche (Stefan, 15.12.2026): großes Zeichen, ein Satz, die
 * Haupttaste. Auch der leere Zustand: statt blasser Punkte steht da, was man tun kann.
 */
export default function PageHero({ icon, title, text, children, tone = "#5d7a98" }: { icon: string; title: string; text?: string; children?: ReactNode; tone?: string }) {
  return (
    <section className="phero" style={{ ["--tone" as string]: tone }}>
      <div className="min-w-0 flex-1">
        <h3>{title}</h3>
        {text && <p>{text}</p>}
        {children && <div className="phero-do">{children}</div>}
      </div>
      <span className="phero-dots" aria-hidden><span className="plain-sign" style={{ width: 56, height: 56 }}><img src={`/icons3d/${icon}.png`} alt="" className="plain-sign-hell" /><img src={`/icons3d/dunkel/${icon}.png`} alt="" className="plain-sign-dunkel" /></span></span>
    </section>
  );
}
