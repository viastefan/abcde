/**
 * Rollen-Badge (Ansage Stefan, 11.12.2026): EINE ruhige Badge-Form mit
 * EINER Schriftfarbe für ALLE Personen und Accounts — Primär-Weich als
 * Grund, Primär als Schrift. Keine Zufalls- oder Personenfarben.
 */
export default function RoleBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-primary-soft px-2.5 py-0.5 text-[12px] font-bold tracking-tight text-primary">
      {label}
    </span>
  );
}
