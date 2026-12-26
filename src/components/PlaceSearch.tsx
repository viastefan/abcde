"use client";

/**
 * Orts-Auswahl aus der Ortsdatenbank (GeoNames, CC BY 4.0): Tippen
 * (PLZ oder Ortsname) → Vorschläge mit echten Daten → Auswahl füllt
 * Adresse + Koordinaten des Einsatzorts. So werden Orte mit realen
 * Ortsdaten eingetragen statt Koordinaten von Hand zu tippen.
 */
import { useEffect, useRef, useState } from "react";
import type { Place } from "@/lib/places";

export default function PlaceSearch({
  onSelect,
  inputCls,
  wrapCls = "relative mt-2",
  placeholder = "Ort oder PLZ suchen — füllt Adresse + Koordinaten",
  credit = true,
}: {
  onSelect: (place: Place) => void;
  inputCls: string;
  wrapCls?: string;
  placeholder?: string;
  credit?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  function onChange(value: string) {
    setQuery(value);
    if (timer.current) clearTimeout(timer.current);
    if (value.trim().length < 2) {
      setResults([]);
      setOpen(false);
      return;
    }
    timer.current = setTimeout(() => {
      void fetch(`/api/places?q=${encodeURIComponent(value.trim())}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          setResults((d?.results as Place[]) || []);
          setOpen(true);
        })
        .catch(() => undefined);
    }, 180);
  }

  return (
    <div ref={boxRef} className={wrapCls}>
      <input
        value={query}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => results.length > 0 && setOpen(true)}
        placeholder={placeholder}
        className={inputCls}
        aria-label="Ort oder Postleitzahl suchen"
        autoComplete="off"
      />
      {open && results.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-line dark:bg-[#070e1e]">
          {results.map((p) => (
            <li key={`${p.zip}-${p.place}`}>
              <button
                type="button"
                onClick={() => {
                  onSelect(p);
                  setQuery(`${p.zip} ${p.place}`);
                  setOpen(false);
                }}
                className="flex w-full items-baseline gap-2 px-4 py-2.5 text-left transition hover:bg-fill"
              >
                <span className="shrink-0 text-[14px] font-bold tabular-nums">{p.zip}</span>
                <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{p.place}</span>
                <span className="shrink-0 text-[14px] font-medium text-faint">{p.state}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {credit && (
        <p className="mt-1.5 text-[14px] font-medium text-faint">
          Ortsdaten: GeoNames (CC BY 4.0) — Koordinaten = Ortsmitte, der Radius fängt den Rest ab.
        </p>
      )}
    </div>
  );
}
