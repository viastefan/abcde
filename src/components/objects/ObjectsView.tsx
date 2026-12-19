"use client";

import PlaceCover from "../PlaceCover";
import PageAction from "../PageAction";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSiteLook } from "@/lib/site-look";
import ObjectIcon from "../ObjectIcon";
import Avatar from "../Avatar";
import { WordLoader } from "../Logo";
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
      <header className="obj-head">
        <h1 className="page-title">Objekte</h1>
        <PageAction label="Neues Objekt" onClick={() => window.dispatchEvent(new Event(CREATE_PROJECT_EVENT))}>
          Neues Objekt
        </PageAction>
      </header>

      {rows === null ? (
        <WordLoader className="mt-10 py-16" />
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
            <ul className="oc2-grid mt-6">
              {shown.map((o) => (
                <li key={o.id} className="min-w-0">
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
 * Objekt-Container (14.12.2026): Bild oben, Name, wer gerade vor Ort ist
 * (mit Startzeit), drei Zahlen. Alles zu einem Objekt in einem Container.
 */
function hm(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", hour12: false });
}

export function ObjectCard({ row, onOpen }: { row: ObjectRow; onOpen: () => void }) {
  const live = row.liveNow || [];
  const done = row.todayDone ?? 0;
  const today = row.todayTasks ?? 0;
  const week = Math.round(((row.weekMs || 0) / 36e5) * 10) / 10;
  const warn = [
    row.absent > 0 ? (row.absent === 1 ? "1 fällt aus" : `${row.absent} fallen aus`) : "",
    row.deadline?.remind ? `Frist in ${row.deadline.daysLeft} T.` : "",
  ].filter(Boolean);
  const { color } = useSiteLook(row.name);
  return (
    <button type="button" onClick={onOpen} className="obj-card obj-card2 press">
      <span className="oc2-cover" style={row.imageUrl ? undefined : { background: `color-mix(in srgb, ${color} 13%, var(--color-paper))` }} aria-hidden>
        {row.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.imageUrl} alt="" loading="lazy" />
        ) : (
          <PlaceCover place={row} />
        )}
        {live.length > 0 && (
          <span className="oc2-live">
            <i /> {live.length} live
          </span>
        )}
      </span>
      <span className="oc2-body">
        <span className="oc2-name">{row.name}</span>
        <span className="oc2-sub">{[row.city, row.customer].filter(Boolean).join(", ") || "Adresse ergänzen"}</span>

        {warn.length > 0 && (
          <span className="obj-tags oc2-warn">
            {warn.map((w) => (
              <Tag key={w} tone="warn">
                {w}
              </Tag>
            ))}
          </span>
        )}

        <span className="oc2-crew">
          {(() => {
            const rest = (row.crew || []).filter((p) => !live.some((l) => l.email === p.email));
            const all = [...live.map((p) => ({ ...p, on: true })), ...rest.map((p) => ({ ...p, on: false }))];
            if (all.length === 0) return <span className="oc2-none">Noch niemand eingeteilt</span>;
            return (
              <>
                <span className="oc2-stack">
                  {all.slice(0, 5).map((p) => (
                    <span key={p.email} className={p.on ? "oc2-on" : undefined}>
                      <Avatar name={p.name} email={p.email} avatarUrl={p.avatarUrl} size={32} noMenu />
                    </span>
                  ))}
                  {all.length > 5 && <span className="oc2-more">+{all.length - 5}</span>}
                </span>
                {live.length > 0 && <span className="oc2-since">{live.length === 1 ? `${live[0].name.split(" ")[0]} seit ${hm(live[0].startAt)}` : `${live.length} vor Ort`}</span>}
              </>
            );
          })()}
        </span>

        <span className="oc2-facts">
          <span>
            <b>{today ? `${done}/${today}` : "–"}</b>
            <em>Heute</em>
          </span>
          <span>
            <b>{week ? String(week).replace(".", ",") + " h" : "–"}</b>
            <em>Woche</em>
          </span>
          <span>
            <b>{row.openTasks || "–"}</b>
            <em>Offen</em>
          </span>
        </span>

      </span>
    </button>
  );
}
