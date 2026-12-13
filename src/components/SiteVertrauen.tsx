import Link from "next/link";

/**
 * Vertrauen (Website-Umbau 13.12.2026): vier kurze Antworten, jede aus
 * dem Produkt belegt — Zählung (lib/tarif.ts abrechenbareMitarbeiter),
 * Kunden-Rolle (api/inspections), Prüfsummen-Kette (lib/protocol.ts),
 * Kündigung zum Monatsende ohne Löschen (Einstellungen → Abo).
 */
const PUNKTE = [
  {
    q: "Wer zählt als Mitarbeiter?",
    a: "Nur wer im Einsatz arbeitet. Inhaber, Disposition und Kunden zählen nie.",
  },
  {
    q: "Sieht mein Kunde mit?",
    a: "Wenn du ihn einlädst, sieht er die Kontrollen zu seinen Objekten und kann selbst eine erfassen.",
  },
  {
    q: "Hält das Protokoll einer Prüfung stand?",
    a: "Jeder Eintrag trägt eine Prüfsumme, in die der vorige einfließt. Eine spätere Änderung ist nachweisbar.",
  },
  {
    q: "Komme ich wieder raus?",
    a: "Kündigen geht in den Einstellungen, zum Monatsende. Deine Daten bleiben einsehbar.",
  },
];

export default function SiteVertrauen() {
  return (
    <section id="fragen" className="scroll-mt-28 py-20 sm:py-32">
      <h2 className="max-w-3xl">Die Fragen, die vor dem Wechsel kommen.</h2>
      <div className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-2">
        {PUNKTE.map((p) => (
          <div key={p.q}>
            <h3>{p.q}</h3>
            <p className="mt-2 text-soft">{p.a}</p>
          </div>
        ))}
      </div>
      <Link href="/faq" className="site-link mt-12 inline-block text-[18px] font-bold">
        Alle Fragen →
      </Link>
    </section>
  );
}
