"use client";

import { useEffect, useRef, useState } from "react";
import ObjectIcon from "./ObjectIcon";
import type { JobSite } from "@/lib/types";

/**
 * „Ort oder Kunde" mit Vorschlägen (Stefan, 14.12.2026):
 *  - Objekte der Firma zuerst (passend zum Getippten),
 *  - Orte im DACH-Raum (PLZ/Orte DE, Orte AT/CH),
 *  - für Admin/Inhaber zusätzlich echte Adressen (OpenStreetMap),
 *  - „@" schlägt Kunden vor (nur Admin/Inhaber).
 * Die Liste steht direkt unter dem Feld (kein schwebendes Pop-up, das
 * in der Karte abgeschnitten würde). Pfeiltasten + Enter gehen auch.
 */
type Row = { key: string; kind: "site" | "place" | "addr" | "cust"; title: string; sub?: string; value: string };

export default function LabelPicker({
  value,
  onChange,
  sites,
}: {
  value: string;
  onChange: (v: string) => void;
  sites: JobSite[];
}) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [admin, setAdmin] = useState(false);
  const [hi, setHi] = useState(0);
  const seq = useRef(0);
  const box = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void fetch("/api/places?q=", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setAdmin(Boolean(j?.admin)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!open) return;
    const q = value.trim();
    const n = ++seq.current;
    const siteRows: Row[] = sites
      .filter((s) => !q || q.startsWith("@") || s.name.toLowerCase().includes(q.toLowerCase()))
      .filter(() => !q.startsWith("@"))
      .slice(0, 5)
      .map((s) => ({ key: `s${s.id}`, kind: "site", title: s.name, sub: s.address || "Objekt", value: s.name }));
    if (q.length < 2 && !q.startsWith("@")) {
      setRows(siteRows);
      setHi(0);
      return;
    }
    const t = window.setTimeout(async () => {
      const res = await fetch(`/api/places?q=${encodeURIComponent(q)}&addr=1`, { cache: "no-store" }).catch(() => null);
      if (!res?.ok || n !== seq.current) return;
      const j = (await res.json()) as {
        admin?: boolean;
        results?: { zip: string; place: string; state: string; country?: string }[];
        addresses?: { label: string; country?: string }[];
        customers?: { id: string; name: string; sub?: string }[];
      };
      setAdmin(Boolean(j.admin));
      const out: Row[] = [
        ...(j.customers || []).map((c) => ({ key: `c${c.id}`, kind: "cust" as const, title: c.name, sub: c.sub || "Kunde", value: c.name })),
        ...siteRows,
        ...(j.addresses || []).map((a) => ({ key: `a${a.label}`, kind: "addr" as const, title: a.label, sub: a.country === "DE" ? "Adresse" : `Adresse, ${a.country}`, value: a.label })),
        ...(j.results || []).map((p) => ({
          key: `p${p.zip}${p.place}${p.country}`,
          kind: "place" as const,
          title: [p.zip, p.place].filter(Boolean).join(" "),
          sub: [p.state, p.country === "AT" ? "Österreich" : p.country === "CH" ? "Schweiz" : "Deutschland"].filter(Boolean).join(", "),
          value: [p.zip, p.place].filter(Boolean).join(" "),
        })),
      ].slice(0, 9);
      setRows(out);
      setHi(0);
    }, 180);
    return () => window.clearTimeout(t);
  }, [value, open, sites]);

  useEffect(() => {
    if (!open) return;
    const off = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", off);
    return () => document.removeEventListener("pointerdown", off);
  }, [open]);

  const pick = (r: Row) => {
    onChange(r.value);
    setOpen(false);
  };

  return (
    <div ref={box} className="mt-3">
      <input
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (!open || !rows.length) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setHi((h) => (h + 1) % rows.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHi((h) => (h - 1 + rows.length) % rows.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            pick(rows[hi]);
          } else if (e.key === "Escape") setOpen(false);
        }}
        placeholder={admin ? "Ort, Adresse oder @Kunde" : "Ort oder Objekt"}
        aria-label="Ort oder Kunde"
        aria-expanded={open}
        aria-autocomplete="list"
        role="combobox"
        autoComplete="off"
        className="shift-input w-full rounded-full px-4 py-3 text-base outline-none"
      />
      {open && rows.length > 0 && (
        <ul role="listbox" className="shift-suggest mt-2 flex flex-col rounded-[22px] p-1.5">
          {rows.map((r, i) => (
            <li key={r.key}>
              <button
                type="button"
                role="option"
                aria-selected={i === hi}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => pick(r)}
                onMouseEnter={() => setHi(i)}
                className={`flex w-full items-center gap-3 rounded-[16px] px-3 py-2.5 text-left transition ${i === hi ? "is-hi" : ""}`}
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center text-primary" aria-hidden>
                  {r.kind === "site" ? (
                    <ObjectIcon name={r.title} size={24} bare />
                  ) : r.kind === "cust" ? (
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="8.5" r="3.6" /><path d="M5 20a7 7 0 0 1 14 0" /></svg>
                  ) : r.kind === "addr" ? (
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20V9l8-5 8 5v11" /><path d="M10 20v-5h4v5" /></svg>
                  ) : (
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11Z" /><circle cx="12" cy="10" r="2.5" /></svg>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{r.title}</span>
                  {r.sub && <span className="block truncate text-[14px] font-medium opacity-60">{r.sub}</span>}
                </span>
              </button>
            </li>
          ))}
          {rows.some((r) => r.kind === "place" || r.kind === "addr") && (
            <li className="px-3 pb-1 pt-1.5 text-[14px] font-medium opacity-50">Orte: GeoNames (CC BY 4.0), Adressen: OpenStreetMap</li>
          )}
        </ul>
      )}
    </div>
  );
}
