import Link from "next/link";

/**
 * Bausteine für Unterseiten im neuen System (Stefan, 22.12.2026): zentrierter Kopf, Rahmen mit Eck-Kreuzen,
 * Tabelle mit feinen Linien, Fragenliste. Reine Server-Bausteine, ohne Skript.
 */
export function SbnKopf({ h1, text, children, marke }: { h1: React.ReactNode; text: string; children?: React.ReactNode; marke?: string }) {
  return (
    <header className="sbn-kopf">
      {marke ? <span className="sbn-marke"><i aria-hidden />{marke}</span> : null}
      <h1>{h1}</h1>
      <p>{text}</p>
      {children ? <div className="sbn-acts">{children}</div> : null}
    </header>
  );
}

export function SbnRahmen({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`sbn-rahmen ${className}`}>
      <i className="sbn-eck" aria-hidden /><i className="sbn-eck" aria-hidden /><i className="sbn-eck" aria-hidden /><i className="sbn-eck" aria-hidden />
      {children}
    </div>
  );
}

export function SbnFragen({ titel, fragen }: { titel: string; fragen: [string, string][] }) {
  return (
    <section className="sbn-sek sbn-faq">
      <h2>{titel}</h2>
      <div className="sbn-fragen">
        {fragen.map(([f, a]) => (
          <details key={f}>
            <summary>{f}<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden><path d="M2 4.5l4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function SbnMehr({ links }: { links: [string, string][] }) {
  return (
    <p className="sbn-mehr">
      {links.map(([href, l]) => (
        <Link prefetch={false} key={href} href={href}>{l}<svg width="6" height="10" viewBox="0 0 6 10" fill="none" aria-hidden><path d="M1 1l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></Link>
      ))}
    </p>
  );
}

export const faqLd = (fragen: [string, string][]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: fragen.map(([f, a]) => ({ "@type": "Question", name: f, acceptedAnswer: { "@type": "Answer", text: a } })),
});
