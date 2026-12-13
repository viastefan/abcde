"use client";

/**
 * Preise-Pop-up (Stefan, 11.12.2026, 20:37 Uhr — Muster festag.app):
 * Klick aufs Preise-Icon in der Sidebar öffnet DIESES Pop-up mit allen
 * Plänen — keine eigene Seite. Preise kommen aus lib/tarif.ts (eine
 * Stelle); solange ein Preis offen ist, steht ehrlich „Preis folgt".
 *
 * CLEANER + SOFORT (Stefan, 23:49 Uhr): Wenig Text, ruhige Karten,
 * KEIN Verlauf-Knopf (solides Primär-Blau). Der Inhalt rendert SOFORT
 * aus den lokalen Tarif-Daten — der Firmen-Stand (aktueller Plan,
 * Inhaber) lädt asynchron nach und blockiert nichts; bis er da ist,
 * gilt Free als Ausgangspunkt und die Aktivieren-Knöpfe sind da.
 */
import Sheet from "./Sheet";
import TarifCards from "./TarifCards";

export default function PreiseSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} label="Tarife">
      <div className="px-1 pb-2">
        <p className="text-[28px] font-extrabold tracking-[-0.03em]">Tarife</p>
        <div className="mt-4">
          <TarifCards active={open} />
        </div>
      </div>
    </Sheet>
  );
}
