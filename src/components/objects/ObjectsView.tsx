"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ObjectIcon from "../ObjectIcon";
import { IrisLoader } from "../IrisMoments";
import { CREATE_PROJECT_EVENT, SITES_CHANGED_EVENT } from "../ProjectCreateSheet";
import ObjectFileView from "./ObjectFile";
import { Tag, type ObjectRow } from "./shared";

/**
 * Objekte (13.12.2026): Liste aller Objekte der Firma (nur Admin) und
 * die Objekt-Akte. Desktop: Die Seitenleiste ist die Liste („links
 * wählen") — ein gewähltes Objekt füllt den Inhalt rechts. Ohne Wahl
 * steht die Übersicht als Karten-Raster mit Suche und Sortierung.
 */
export default function ObjectsView({
  selectedId,
  onSelect,
}: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const [rows, setRows] = useState<ObjectRow[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"name" | "aktiv">("name");

  const load = useCallback(async () => {
    const res = await fetch("/api/objects", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      setError("Objekte konnten nicht geladen werden.");
      setRows((r) => r || []);
      return;
    }
    const d = await res.json();
    setError("");
    setRows(d.objects || []);
  }, []);

  useEffect(() => {
    void load();
    const on = () => void load();
    window.addEventListener(SITES_CHANGED_EVENT, on);
    window.addEventListener("schifta:objects-changed", on);
    return () => {
      window.removeEventListener(SITES_CHANGED_EVENT, on);
      window.removeEventListener("schifta:objects-changed", on);
    };
  }, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (rows || []).filter(
      (r) => !q || [r.name, r.address, r.city, r.customer].some((v) => (v || "").toLowerCase().includes(q)),
    );
    return [...list].sort((a, b) =>
      sort === "name" ? a.name.localeCompare(b.name, "de") : (b.lastActivity || "").localeCompare(a.lastActivity || ""),
    );
  }, [rows, query, sort]);

  if (selectedId) {
    return <ObjectFileView key={selectedId} id={selectedId} onGone={() => onSelect(null)} />;
  }

  const deadlines = (rows || []).filter((r) => r.deadline?.remind).length;
  const absent = (rows || []).filter((r) => r.absent > 0).length;
  const info =
    rows === null
      ? ""
      : rows.length === 0
        ? "Noch keine Objekte."
        : [
            `${rows.length} ${rows.length === 1 ? "Objekt" : "Objekte"}`,
            absent ? `${absent} mit Ausfall` : "",
            deadlines ? `${deadlines} ${deadlines === 1 ? "Frist läuft" : "Fristen laufen"}` : "",
          ]
            .filter(Boolean)
            .join(", ");

  return (
    <div>
      <header className="obj-head flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="obj-h1">Objekte</h1>
          {info && <p className="mt-1.5 text-[16px] font-bold text-soft">{info}</p>}
        </div>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(CREATE_PROJECT_EVENT))}
          className="press inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-[14.5px] font-bold"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
            <path d="M12 5v14M5 12h14" />
          </svg>
          Neues Objekt
        </button>
      </header>

      {rows === null ? (
        <IrisLoader className="mt-10 py-16" />
      ) : rows.length === 0 ? (
        <div className="task-card mt-8 flex flex-col items-center rounded-[26px] px-6 py-12 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons3d/objekte.png" alt="" aria-hidden className="h-20 w-20 object-contain" />
          <p className="mt-4 max-w-[340px] text-[19px] font-extrabold tracking-tight">
            Lege dein erstes Objekt an — Adresse genügt, den Rest bauen wir zusammen.
          </p>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event(CREATE_PROJECT_EVENT))}
            className="press mt-6 h-10 rounded-full bg-primary px-5 text-[14.5px] font-bold"
          >
            Objekt anlegen
          </button>
        </div>
      ) : (
        <>
          <div className="mt-7 flex flex-wrap items-center gap-2.5">
            <label className="obj-field flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full px-4 sm:max-w-[420px]">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden className="shrink-0 opacity-60">
                <circle cx="11" cy="11" r="6.5" />
                <path d="m20 20-4.2-4.2" />
              </svg>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Name, Adresse oder Kunde"
                className="min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none placeholder:text-faint"
              />
            </label>
            <div className="obj-seg flex h-11 items-center rounded-full p-1" role="tablist" aria-label="Sortierung">
              {(["name", "aktiv"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={sort === k}
                  onClick={() => setSort(k)}
                  className={`h-9 rounded-full px-4 text-[14.5px] font-bold transition ${sort === k ? "obj-seg-on" : "text-soft"}`}
                >
                  {k === "name" ? "Name" : "Zuletzt aktiv"}
                </button>
              ))}
            </div>
          </div>
          {error && <p className="mt-4 text-[15px] font-semibold text-danger">{error}</p>}
          {shown.length === 0 ? (
            <p className="mt-8 text-[16px] font-bold">Kein Objekt passt zu „{query}“.</p>
          ) : (
            <ul className="mt-6 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {shown.map((o) => (
                <li key={o.id}>
                  <ObjectCard row={o} onOpen={() => onSelect(o.id)} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Objekt-Container (Stefans Wunsch): großes farbiges Objekt-Zeichen,
 * Name, darunter zwei kräftige Sätze, was hier Sache ist (aus echten
 * Daten), Tags einzeilig.
 */
function ObjectCard({ row, onOpen }: { row: ObjectRow; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="task-card obj-card press flex h-full w-full flex-col rounded-[26px] p-5 text-left">
      <span className="flex items-center gap-4">
        <ObjectIcon name={row.name} imageUrl={row.imageUrl} size={58} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[20px] font-extrabold tracking-tight">{row.name}</span>
          <span className="mt-0.5 block truncate text-[15px] font-bold text-soft">
            {[row.city, row.customer].filter(Boolean).join(", ") || "Adresse ergänzen"}
          </span>
        </span>
      </span>
      <span className="obj-summary mt-4 block">{row.summary.join(" ")}</span>
      <span className="obj-tags mt-4">
        {row.absent > 0 && <Tag tone="warn">{row.absent === 1 ? "1 fällt aus" : `${row.absent} fallen aus`}</Tag>}
        {row.deadline?.remind && <Tag tone="warn">Frist in {row.deadline.daysLeft} T.</Tag>}
        {row.openTasks > 0 && <Tag tone="info">{row.openTasks} offen</Tag>}
        <Tag>{row.areas === 1 ? "1 Bereich" : `${row.areas} Bereiche`}</Tag>
        <Tag>{row.team === 1 ? "1 Person" : `${row.team} Personen`}</Tag>
        {!row.hasContract && <Tag>ohne Vertrag</Tag>}
      </span>
    </button>
  );
}
