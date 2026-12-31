import NeuKopf from "@/components/neu/NeuKopf";
import n from "@/components/neu/neu.module.css";

/**
 * Ladezustand der Unterseiten (Stefan, 17.12.2026: „wenn ich Unterseiten anklicke, dauert es, bis ich drüben bin"):
 * Der Klick wechselt sofort, der neue Kopf bleibt stehen, darunter liegt der ruhige Seitengrund mit zwei leisen Balken an der Stelle der Überschrift.
 */
export default function SiteLaden() {
  return (
    <main className={n.seite} aria-busy="true">
      <NeuKopf />
      <div className={n.laedt} aria-hidden><i /><i /><u /></div>
    </main>
  );
}
