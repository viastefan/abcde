/**
 * Live-Punkt (Stefan, 11.12.2026): dauerhaft pochender, dicker
 * grüner Puls für Personen im laufenden Einsatz — auf der Karte,
 * in den Projekt-Reihen und in der Live-Liste überall dasselbe
 * Signal. Reine CSS-Animation (globals.css `.live-pulse`).
 * Live-Standort selbst bleibt Opt-in-Sache der Schicht-Logik —
 * dieser Punkt zeigt nur „im Einsatz" (laufende Schicht).
 */
export default function LiveDot({ label = "Im Einsatz" }: { label?: string }) {
  return <span className="live-pulse" role="img" aria-label={label} title={label} />;
}
