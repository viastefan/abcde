"use client";

/**
 * Projekt + Objekt anlegen ODER pflegen — EIN grosses Drag-Sheet
 * (Stefan, 11.12.2026, 23:48 Uhr), seit 12.12.2026 (11:15 Uhr) als
 * EIGENE Komponente, die von überall öffnen kann: aus der
 * Admin-Ansicht, aus dem Projekt-Wechsler der Kopfzeile und aus dem
 * Erstellen-Menü (Plus im Header / in der Sidebar). Öffnen per
 * window-Event „schifta:create-project" (GlobalProjectCreateSheet
 * unten) oder direkt als Komponente. Speichern = POST /api/company
 * site.add bzw. site.update (Bearbeiten aus der Admin-Liste) —
 * danach feuert „schifta:sites-changed", damit Wechsler, Kopfzeile
 * und Listen den Ort sofort zeigen.
 *
 * STANDORT VOLLSTÄNDIG (Stefan, 12.12.2026, 14:15 Uhr, „ganz
 * wichtig"): Der Admin trägt ALLE Daten des Objekts ein — Straße +
 * Hausnummer, PLZ, Ort und Koordinaten sind PFLICHT, damit zu jedem
 * Projekt ein genauer Standort hinterlegt ist (Mitarbeiter sehen
 * ihn im Dashboard inkl. Navigation). Die Ortssuche füllt PLZ/Ort +
 * Koordinaten, die Straße wird von Hand ergänzt.
 */
import { useEffect, useState } from "react";
import type { JobSite } from "@/lib/types";
import Sheet from "./Sheet";
import PlaceSearch from "./PlaceSearch";

const inputCls =
  "w-full rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70";

export const CREATE_PROJECT_EVENT = "schifta:create-project";
export const SITES_CHANGED_EVENT = "schifta:sites-changed";

/** Ältere Objekte tragen die Adresse nur als einen String
    („Altstadt 12, 84028 Landshut") — für das Bearbeiten-Formular
    in die strukturierten Felder zerlegen, so gut es geht. */
function splitAddress(address?: string): { street: string; zip: string; city: string } {
  if (!address) return { street: "", zip: "", city: "" };
  const m = address.match(/^(.*?),\s*(\d{5})\s+(.+)$/);
  if (m) return { street: m[1].trim(), zip: m[2], city: m[3].trim() };
  const m2 = address.match(/^(\d{5})\s+(.+)$/);
  if (m2) return { street: "", zip: m2[1], city: m2[2].trim() };
  return { street: address, zip: "", city: "" };
}

export default function ProjectCreateSheet({
  open,
  onClose,
  onCreated,
  site,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
  /** Gesetzt = Bearbeiten-Modus für dieses bestehende Objekt. */
  site?: JobSite | null;
}) {
  const editing = Boolean(site);
  const [name, setName] = useState("");
  const [street, setStreet] = useState("");
  const [zip, setZip] = useState("");
  const [city, setCity] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [radius, setRadius] = useState("200");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  // Beim Öffnen vorbefüllen (Bearbeiten) bzw. leeren (Anlegen).
  useEffect(() => {
    if (!open) return;
    if (site) {
      const parts = {
        street: site.street ?? splitAddress(site.address).street,
        zip: site.zip ?? splitAddress(site.address).zip,
        city: site.city ?? splitAddress(site.address).city,
      };
      setName(site.name);
      setStreet(parts.street);
      setZip(parts.zip);
      setCity(parts.city);
      setLat(String(site.lat));
      setLng(String(site.lng));
      setRadius(String(site.radiusM || 200));
    } else {
      setName("");
      setStreet("");
      setZip("");
      setCity("");
      setLat("");
      setLng("");
      setRadius("200");
    }
    setNote("");
  }, [open, site]);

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

  const complete =
    name.trim() && street.trim() && zip.trim() && city.trim() && lat.trim() && lng.trim();

  async function save() {
    if (!complete) return;
    setBusy(true);
    setNote("");
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: editing ? "site.update" : "site.add",
        ...(editing ? { siteId: site!.id } : {}),
        name,
        street: street.trim(),
        zip: zip.trim(),
        city: city.trim(),
        lat,
        lng,
        radiusM: Number(radius) || 200,
      }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (res?.ok) {
      window.dispatchEvent(new Event(SITES_CHANGED_EVENT));
      onCreated?.();
      onClose();
    } else {
      setNote((data as { error?: string }).error || "Speichern fehlgeschlagen.");
    }
  }

  return (
    <Sheet open={open} onClose={onClose} label={editing ? "Projekt bearbeiten" : "Projekt anlegen"} size="lg">
      <div className="px-1 pb-2 pt-1">
        <h3 className="text-headline font-bold tracking-tight">
          {editing ? "Projekt bearbeiten" : "Projekt anlegen"}
        </h3>
        <p className="mt-1.5 text-[15px] text-soft">
          {editing
            ? "Adresse und Standort des Objekts pflegen — das Team sieht den genauen Standort im Dashboard."
            : "Projekt und Objekt entstehen in einem Schritt — mit vollständiger Adresse und genauem Standort."}
        </p>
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
          value={street}
          onChange={(e) => setStreet(e.target.value)}
          placeholder="Straße + Hausnummer"
          className={`${inputCls} mt-2`}
          aria-label="Straße und Hausnummer des Einsatzorts"
          autoComplete="street-address"
        />
        <div className="mt-2 grid grid-cols-[110px_1fr] gap-2">
          <input
            value={zip}
            onChange={(e) => setZip(e.target.value)}
            placeholder="PLZ"
            inputMode="numeric"
            className={inputCls}
            aria-label="Postleitzahl des Einsatzorts"
            autoComplete="postal-code"
          />
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Ort"
            className={inputCls}
            aria-label="Ort des Einsatzorts"
            autoComplete="address-level2"
          />
        </div>
        <PlaceSearch
          inputCls={inputCls}
          onSelect={(p) => {
            setZip(p.zip);
            setCity(p.place);
            setLat(String(p.lat));
            setLng(String(p.lng));
            if (!name.trim()) setName(p.place);
            setNote(`„${p.place}" übernommen — PLZ, Ort und Koordinaten sind gesetzt. Bitte noch Straße + Hausnummer eintragen.`);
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
          disabled={busy || !complete}
          className="mt-5 w-full rounded-full bg-primary py-3.5 text-base font-semibold text-white transition hover:bg-primary/85 disabled:opacity-50"
        >
          {busy ? "Speichert …" : editing ? "Änderungen speichern" : "Projekt speichern"}
        </button>
        {!complete && (
          <p className="mt-3 text-[13px] text-soft">
            Bitte vollständig ausfüllen: Name, Straße, PLZ, Ort und Koordinaten — so ist der Standort exakt hinterlegt.
          </p>
        )}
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
