import Link from "next/link";
import { IrisMarkTon } from "./Logo";

/**
 * Abschluss (Website-Umbau 13.12.2026): ruhige Iris (grau, nie blau), ein
 * Satz, eine Taste.
 */
export default function FinaleBand() {
  return (
    <section className="py-20 text-center sm:py-32">
      <div className="flex justify-center text-ink" aria-hidden>
        <IrisMarkTon size={104} />
      </div>
      <h2 className="mx-auto mt-8 max-w-3xl">Morgen früh plant sich die Woche nicht mehr auf Zetteln.</h2>
      <Link
        href="/register?von=finale"
        className="site-btn mt-10 inline-flex h-12 items-center rounded-full px-7 text-[16px] font-bold transition"
      >
        Kostenlos starten
      </Link>
    </section>
  );
}
