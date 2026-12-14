"use client";

/**
 * Adress-Vorschläge (Stefan, 14.12.2026, 17:02 Uhr): beim Tippen kommen
 * ganze Adressen aus der DACH-Datenbank (Straße, Hausnummer, PLZ, Ort,
 * Koordinaten über /api/places mit addr=1) und darunter Orte/PLZ aus der
 * lokalen Ortsdatenbank. Eine Auswahl füllt alles auf einmal.
 */
import { useEffect, useRef, useState } from "react";
import type { Place } from "@/lib/places";

export type Addr = { label: string; name?: string; street?: string; zip?: string; city?: string; country?: string; lat: number; lng: number };

export default function AddressSearch({
  value,
  onChange,
  context = "",
  placeholder,
  className,
  wrapCls = "relative pcs-row",
  ariaLabel,
  autoComplete = "off",
  onPickAddress,
  onPickPlace,
  minChars = 3,
  showPlaces = true,
  bias = null,
}: {
  value: string;
  onChange: (v: string) => void;
  /** Wird an die Suche angehängt (z. B. PLZ + Ort bei der Straßen-Zeile). */
  context?: string;
  placeholder: string;
  className: string;
  wrapCls?: string;
  ariaLabel: string;
  autoComplete?: string;
  onPickAddress: (a: Addr) => void;
  onPickPlace?: (p: Place) => void;
  minChars?: number;
  /** Orte/PLZ aus der lokalen Datenbank unter den Adressen zeigen (bei der Namenssuche aus). */
  showPlaces?: boolean;
  /** Suche in der Nähe dieses Punkts bevorzugen (Standort des Geräts, wenn schon freigegeben). */
  bias?: { lat: number; lng: number } | null;
}) {
  const [addresses, setAddresses] = useState<Addr[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);
  const box = useRef<HTMLDivElement | null>(null);
  const skip = useRef(false);

  useEffect(() => {
    const on = (e: Event) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", on);
    return () => document.removeEventListener("pointerdown", on);
  }, []);

  useEffect(() => {
    if (skip.current) {
      skip.current = false;
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    const q = value.trim();
    if (q.length < minChars) {
      setAddresses([]);
      setPlaces([]);
      setOpen(false);
      return;
    }
    const my = ++seq.current;
    timer.current = setTimeout(() => {
      const full = context ? `${q}, ${context}` : q;
      const near = bias ? `&lat=${bias.lat.toFixed(3)}&lng=${bias.lng.toFixed(3)}` : "";
      void fetch(`/api/places?addr=1&q=${encodeURIComponent(full)}${near}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d || my !== seq.current) return;
          setAddresses((d.addresses as Addr[]) || []);
          setPlaces(context || !showPlaces ? [] : ((d.results as Place[]) || []));
          setOpen(true);
        })
        .catch(() => undefined);
    }, 220);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, context, minChars, showPlaces]);

  const any = addresses.length + places.length > 0;
  return (
    <div ref={box} className={wrapCls}>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => any && setOpen(true)}
        placeholder={placeholder}
        className={className}
        aria-label={ariaLabel}
        autoComplete={autoComplete}
      />
      {open && any && (
        <ul className="as-list" role="listbox">
          {addresses.map((a) => (
            <li key={`a-${a.label}`}>
              <button
                type="button"
                className="as-item"
                onClick={() => {
                  skip.current = true;
                  setOpen(false);
                  onPickAddress(a);
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M12 21s-7-6.2-7-11.2A7 7 0 0 1 19 9.8C19 14.8 12 21 12 21Z" />
                  <circle cx="12" cy="10" r="2.4" />
                </svg>
                <span className="as-t">{a.label}</span>
                {a.country && a.country !== "DE" && <span className="as-c">{a.country}</span>}
              </button>
            </li>
          ))}
          {places.map((p) => (
            <li key={`p-${p.zip}-${p.place}`}>
              <button
                type="button"
                className="as-item"
                onClick={() => {
                  skip.current = true;
                  setOpen(false);
                  onPickPlace?.(p);
                }}
              >
                <span className="as-z">{p.zip}</span>
                <span className="as-t">{p.place}</span>
                <span className="as-c">{p.state}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
