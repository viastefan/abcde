"use client";

/**
 * Projekt + Objekt anlegen — EIN grosses Drag-Sheet (Stefan,
 * 11.12.2026, 23:48 Uhr), seit 12.12.2026 (11:15 Uhr) als EIGENE
 * Komponente, die von überall öffnen kann: aus der Admin-Ansicht,
 * aus dem Projekt-Wechsler der Kopfzeile und aus dem Erstellen-Menü
 * (Plus im Header / in der Sidebar). Öffnen per window-Event
 * „schifta:create-project" (GlobalProjectCreateSheet unten) oder
 * direkt als Komponente. Speichern = POST /api/company site.add —
 * danach feuert „schifta:sites-changed", damit Wechsler, Kopfzeile
 * und Listen den neuen Ort sofort zeigen.
 */
import { useEffect, useState } from "react";
import Sheet from "./Sheet";
import PlaceSearch from "./PlaceSearch";

const inputCls =
  "w-full rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70";

export const CREATE_PROJECT_EVENT = "schifta:create-project";
export const SITES_CHANGED_EVENT = "schifta:sites-changed";

export default function ProjectCreateSheet({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
}) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [radius, setRadius] = useState("200");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  function useMyLocation() {
    if (!("geolocation" in navigator)) {
      setNote("Kein Standort verfügbar.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setNote("Standort übernommen.");
      },
      () => setNote("Standort nicht freigegeben."),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  async function save() {
    if (!name.trim() || !lat.trim() || !lng.trim()) return;
    setBusy(true);
    setNote("");
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "site.add",
        name,
        address: address.trim() || undefined,
        lat,
        lng,
        radiusM: Number(radius) || 200,
      }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (res?.ok) {
      setName("");
      setAddress("");
      setLat("");
      setLng("");
      setNote("");
      window.dispatchEvent(new Event(SITES_CHANGED_EVENT));
      onCreated?.();
      onClose();
    } else {
      setNote((data as { error?: string }).error || "Speichern fehlgeschlagen.");
    }
  }

  return (
    <Sheet open={open} onClose={onClose} label="Projekt anlegen" size="lg">
      <div className="px-1 pb-2 pt-1">
        <h3 className="text-headline font-bold tracking-tight">Projekt anlegen</h3>
        <p className="mt-1.5 text-[15px] text-soft">Projekt und Objekt entstehen in einem Schritt.</p>
        <div className="mt-5 grid gap-2 sm:grid-cols-[1fr_auto]">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name des Projekts / Objekts"
            className={inputCls}
            aria-label="Name des Projekts"
          />
          <button
            onClick={useMyLocation}
            className="rounded-full bg-white px-5 py-3 text-sm font-semibold ring-1 ring-line transition hover:bg-fill"
          >
            Mein Standort
          </button>
        </div>
        <input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Adresse (optional)"
          className={`${inputCls} mt-2`}
          aria-label="Adresse des Einsatzorts"
        />
        <PlaceSearch
          inputCls={inputCls}
          onSelect={(p) => {
            setAddress(`${p.zip} ${p.place}`);
            setLat(String(p.lat));
            setLng(String(p.lng));
            if (!name.trim()) setName(p.place);
            setNote(`„${p.place}" übernommen — Koordinaten aus der Ortsdatenbank. Hausnummer gern in der Adresse ergänzen.`);
          }}
        />
        <div className="mt-2 grid grid-cols-3 gap-2">
          <input
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            placeholder="Breitengrad"
            inputMode="decimal"
            className={inputCls}
            aria-label="Breitengrad"
          />
          <input
            value={lng}
            onChange={(e) => setLng(e.target.value)}
            placeholder="Längengrad"
            inputMode="decimal"
            className={inputCls}
            aria-label="Längengrad"
          />
          <input
            value={radius}
            onChange={(e) => setRadius(e.target.value)}
            placeholder="Radius (m)"
            inputMode="numeric"
            className={inputCls}
            aria-label="Radius in Metern"
          />
        </div>
        <button
          onClick={() => void save()}
          disabled={busy || !name.trim() || !lat.trim() || !lng.trim()}
          className="mt-5 w-full rounded-full bg-primary py-3.5 text-base font-semibold text-white transition hover:bg-primary/85 disabled:opacity-50"
        >
          {busy ? "Speichert …" : "Projekt speichern"}
        </button>
        {note && <p className="mt-3 text-[13px] text-soft">{note}</p>}
      </div>
    </Sheet>
  );
}

/** Globale Instanz: lauscht auf CREATE_PROJECT_EVENT und öffnet das
    Sheet — so kann jeder Punkt der App (Wechsler, Plus-Menü) das
    Anlegen auslösen, ohne Props zu vererben. Einmal in der AppShell
    eingehängt. */
export function GlobalProjectCreateSheet() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(CREATE_PROJECT_EVENT, on);
    return () => window.removeEventListener(CREATE_PROJECT_EVENT, on);
  }, []);
  return <ProjectCreateSheet open={open} onClose={() => setOpen(false)} />;
}
