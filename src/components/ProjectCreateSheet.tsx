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
import { useEffect, useRef, useState } from "react";
import { downscale } from "@/lib/photo";
import type { JobSite } from "@/lib/types";
import Sheet from "./Sheet";
import AddressSearch, { type Addr } from "./AddressSearch";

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
  const [search, setSearch] = useState("");
  const [street, setStreet] = useState("");
  const [zip, setZip] = useState("");
  const [city, setCity] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [radius, setRadius] = useState("200");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  // Runde 1 „Projekt als Master" (Stefan, 14.12.2026): Titelbild (Foto oder
  // automatisch Straßenansicht) und Einladungen direkt beim Anlegen.
  const [photo, setPhoto] = useState<string | null>(null);
  const [invites, setInvites] = useState<{ name: string; email: string }[]>([]);
  const [inName, setInName] = useState("");
  const [inMail, setInMail] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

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
    setPhoto(null);
    setInvites([]);
    setInName("");
    setInMail("");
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
      if (!editing) {
        const addr = `${street.trim()}, ${zip.trim()} ${city.trim()}`;
        // Titelbild: eigenes Foto, sonst automatisch Straßenansicht zur Adresse.
        await fetch("/api/sites/image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(photo ? { name: name.trim(), mode: "upload", dataUrl: photo } : { name: name.trim(), mode: "street", address: addr }),
        }).catch(() => null);
        for (const p of invites) {
          await fetch("/api/admin/members", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(p),
          }).catch(() => null);
        }
      }
      window.dispatchEvent(new Event(SITES_CHANGED_EVENT));
      onCreated?.();
      onClose();
    } else {
      setNote((data as { error?: string }).error || "Speichern fehlgeschlagen.");
    }
  }

  const missing = [
    !name.trim() && "Name",
    !street.trim() && "Straße",
    !zip.trim() && "PLZ",
    !city.trim() && "Ort",
    !(lat.trim() && lng.trim()) && "Standort",
  ].filter(Boolean) as string[];
  const located = Boolean(lat.trim() && lng.trim());
  const mailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(inMail.trim());
  function addInvite() {
    if (!inName.trim() || !mailOk) return;
    if (invites.some((i) => i.email === inMail.trim().toLowerCase())) return;
    setInvites([...invites, { name: inName.trim(), email: inMail.trim().toLowerCase() }]);
    setInName("");
    setInMail("");
  }
  async function pickPhoto(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      setNote("Bitte ein Foto wählen (JPG, PNG oder HEIC).");
      return;
    }
    const d = await downscale(f, 1600, 0.84).catch(() => null);
    if (!d) setNote("Dieses Foto ließ sich nicht lesen.");
    else setPhoto(d);
  }

  return (
    <Sheet open={open} onClose={onClose} label={editing ? "Projekt bearbeiten" : "Projekt anlegen"} size="lg">
      <div className="pcs">
        <h3 className="pcs-h">
          {editing ? "Projekt bearbeiten." : "Projekt anlegen."}{" "}
          <span className="pcs-h2">{editing ? "Adresse und Standort pflegen." : "Name, Adresse, Standort."}</span>
        </h3>

        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name des Objekts"
          className="pcs-name"
          aria-label="Name des Projekts"
        />

        <div className="pcs-group">
          <AddressSearch
            value={search}
            onChange={setSearch}
            placeholder="Adresse, Ort oder PLZ suchen"
            className="pcs-in"
            ariaLabel="Adresse, Ort oder Postleitzahl suchen"
            onPickAddress={(a: Addr) => {
              setSearch("");
              if (a.street) setStreet(a.street);
              if (a.zip) setZip(a.zip);
              if (a.city) setCity(a.city);
              setLat(String(a.lat));
              setLng(String(a.lng));
              if (!name.trim() && a.city) setName(a.street ? `${a.street}` : a.city);
              setNote("");
            }}
            onPickPlace={(p) => {
              setSearch("");
              setZip(p.zip);
              setCity(p.place);
              setLat(String(p.lat));
              setLng(String(p.lng));
              if (!name.trim()) setName(p.place);
              setNote(`${p.zip} ${p.place} übernommen. Straße und Hausnummer fehlen noch.`);
            }}
          />
          <AddressSearch
            value={street}
            onChange={setStreet}
            context={[zip, city].filter(Boolean).join(" ")}
            placeholder="Straße und Hausnummer"
            className="pcs-in"
            ariaLabel="Straße und Hausnummer des Einsatzorts"
            autoComplete="street-address"
            minChars={3}
            onPickAddress={(a: Addr) => {
              if (a.street) setStreet(a.street);
              if (a.zip) setZip(a.zip);
              if (a.city) setCity(a.city);
              setLat(String(a.lat));
              setLng(String(a.lng));
              setNote("");
            }}
            onPickPlace={(p) => {
              setZip(p.zip);
              setCity(p.place);
              setLat(String(p.lat));
              setLng(String(p.lng));
            }}
          />
          <div className="pcs-row pcs-split">
            <input
              value={zip}
              onChange={(e) => setZip(e.target.value)}
              placeholder="PLZ"
              inputMode="numeric"
              className="pcs-in"
              aria-label="Postleitzahl des Einsatzorts"
              autoComplete="postal-code"
            />
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Ort"
              className="pcs-in"
              aria-label="Ort des Einsatzorts"
              autoComplete="address-level2"
            />
          </div>
        </div>

        <button type="button" onClick={useMyLocation} className={`pcs-loc ${located ? "is-set" : ""}`}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {located ? <path d="m5 12.5 4.5 4.5L19 7.5" /> : (<><path d="M12 21s-7-6.2-7-11.2A7 7 0 0 1 19 9.8C19 14.8 12 21 12 21Z" /><circle cx="12" cy="10" r="2.5" /></>)}
          </svg>
          <span className="pcs-loc-t">{located ? "Standort gesetzt" : "Mein Standort verwenden"}</span>
          {located && <span className="pcs-loc-s">Neu setzen</span>}
        </button>

        {!editing && (
          <>
            <div className="pcs-photo">
              <button type="button" className="pcs-photo-btn" onClick={() => fileRef.current?.click()}>
                {photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photo} alt="" className="pcs-photo-img" />
                ) : (
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <rect x="3" y="5" width="18" height="14" rx="3" />
                    <circle cx="9" cy="11" r="1.8" />
                    <path d="m21 16-5-5-8 8" />
                  </svg>
                )}
              </button>
              <div className="pcs-photo-t">
                <strong>{photo ? "Eigenes Foto" : "Bild automatisch"}</strong>
                <button type="button" onClick={() => (photo ? setPhoto(null) : fileRef.current?.click())}>
                  {photo ? "Entfernen" : "Eigenes Foto wählen"}
                </button>
              </div>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { void pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
            </div>

            <h4 className="pcs-sub">Mitwirkende einladen</h4>
            {invites.length > 0 && (
              <ul className="pcs-inv">
                {invites.map((i) => (
                  <li key={i.email}>
                    <span><strong>{i.name}</strong>{i.email}</span>
                    <button type="button" onClick={() => setInvites(invites.filter((x) => x.email !== i.email))} aria-label={`${i.name} entfernen`}>×</button>
                  </li>
                ))}
              </ul>
            )}
            <div className="pcs-group">
              <div className="pcs-row">
                <input value={inName} onChange={(e) => setInName(e.target.value)} placeholder="Name" className="pcs-in" aria-label="Name der Person" autoComplete="off" />
              </div>
              <div className="pcs-row pcs-invrow">
                <input value={inMail} onChange={(e) => setInMail(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addInvite(); } }} placeholder="E-Mail" inputMode="email" className="pcs-in" aria-label="E-Mail der Person" autoComplete="off" />
                <button type="button" className="pcs-invadd" disabled={!inName.trim() || !mailOk} onClick={addInvite}>Hinzufügen</button>
              </div>
            </div>
          </>
        )}

        <details className="pcs-adv">
          <summary>Koordinaten und Radius</summary>
          <div className="pcs-adv-grid">
            <input value={lat} onChange={(e) => setLat(e.target.value)} placeholder="Breitengrad" inputMode="decimal" className="pcs-in pcs-box" aria-label="Breitengrad" />
            <input value={lng} onChange={(e) => setLng(e.target.value)} placeholder="Längengrad" inputMode="decimal" className="pcs-in pcs-box" aria-label="Längengrad" />
            <input value={radius} onChange={(e) => setRadius(e.target.value)} placeholder="Radius in m" inputMode="numeric" className="pcs-in pcs-box" aria-label="Radius in Metern" />
          </div>
        </details>

        <button onClick={() => void save()} disabled={busy || !complete} className="pcs-save">
          {busy ? "Speichert …" : editing ? "Änderungen speichern" : "Projekt speichern"}
        </button>
        {!complete && <p className="pcs-note">Es fehlt noch: {missing.join(", ")}.</p>}
        {note && <p className="pcs-note">{note}</p>}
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
