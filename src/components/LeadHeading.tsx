/**
 * Überschrift „fett + grau im selben Satz" (Stefan, 13.12.2026, 23:27
 * Uhr, Vorlage Stripe-Einrichtung): Der erste Teil steht kräftig, der
 * Rest läuft im selben Satz und in derselben Schrift weiter, nur ruhiger
 * und grau. Ersetzt kleine Unterzeilen unter Überschriften — überall.
 */
export default function LeadHeading({
  strong,
  soft,
  as: Tag = "h1",
  className = "",
  size = "lg",
}: {
  strong: string;
  soft?: string;
  as?: "h1" | "h2" | "h3";
  className?: string;
  size?: "lg" | "md";
}) {
  return (
    <Tag className={`lead-h lead-h-${size} ${className}`}>
      <span className="lead-h-strong">{strong}</span>
      {soft ? <span className="lead-h-soft"> {soft}</span> : null}
    </Tag>
  );
}
