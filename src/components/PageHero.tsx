import type { ReactNode } from "react";

/**
 * Kopf eines Bereichs: ein Satz, darunter leise der Stand und die Tasten. Ohne Kasten und ohne Zeichen (Stefan, 31.12.2026, 23:04: „überall nur noch
 * Nello nehmen"). Ist gar nichts da, steht statt dessen EmptyState mit Nello.
 */
export default function PageHero({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <section className="pkopf">
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {children && <div className="phero-do">{children}</div>}
    </section>
  );
}
