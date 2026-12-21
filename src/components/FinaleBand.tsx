import FinaleHead from "@/components/FinaleHead";

/**
 * Abschluss (Website-Umbau 13.12.2026): ein Satz (wechselt zwischen fünf), eine Taste.
 * Variante „reinigung" (Stefan, 21.12.2026, nur /gebaeudereinigung): Einstiegszeile über der
 * Headline, Haupt-Taste „So läuft der Wechsel" statt „Kostenlos starten", engeres
 * Sektions-Maß (Klasse finale-reinigung, Regeln am Ende von styles/site-head.css).
 */
export default function FinaleBand(props: {
  reinigung?: boolean;
  introKey?: string;
  ctaKey?: string;
  ctaHref?: string;
}) {
  return (
    <section className={`finale py-28 text-center sm:py-48${props.reinigung ? " finale-reinigung" : ""}`}>
      <FinaleHead introKey={props.introKey} ctaKey={props.ctaKey} ctaHref={props.ctaHref} />
    </section>
  );
}
