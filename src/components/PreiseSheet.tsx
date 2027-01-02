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
 * Inhaber) lädt asynchron nach und blockiert nichts. Buchen-Knöpfe
 * kommen erst mit ihm: nur die Inhaberin bucht, für die ganze Firma.
 */
import { useEffect, useState } from "react";
import Sheet from "./Sheet";
import TarifCards from "./TarifCards";

export default function PreiseSheet({ open, onClose, bezahlt = false }: { open: boolean; onClose: () => void; /** Gerade von der Bezahlseite zurück. */ bezahlt?: boolean }) {
  return (
    <Sheet open={open} onClose={onClose} label="Tarife" size="xl">
      <div className="px-1 pb-2">
        <p className="text-[28px] font-extrabold tracking-[-0.03em]">Tarife</p>
        <div className="mt-4">
          <TarifCards active={open} bezahlt={bezahlt} wide />
        </div>
      </div>
    </Sheet>
  );
}

/**
 * Zurück von der Bezahlseite (?tarif=gebucht): Tarife öffnen und sagen, wie es weitergeht.
 * Aus der iPhone-App („Tarif verwalten", ?tarif=verwalten): dieselben Tarife, ohne den Satz nach einer Zahlung.
 */
export function PreiseNachKasse() {
  const [open, setOpen] = useState(false);
  const [bezahlt, setBezahlt] = useState(true);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("tarif")) return;
    const wahl = url.searchParams.get("tarif");
    if (wahl === "gebucht") setOpen(true);
    if (wahl === "verwalten") { setBezahlt(false); setOpen(true); }
    url.searchParams.delete("tarif");
    window.history.replaceState(window.history.state, "", url);
  }, []);
  return <PreiseSheet open={open} onClose={() => setOpen(false)} bezahlt={bezahlt} />;
}
