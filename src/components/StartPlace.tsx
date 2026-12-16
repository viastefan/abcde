"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Sheet from "./Sheet";
import ObjectIcon from "./ObjectIcon";
import { getGeoForStart } from "./Clock";
import { distanceMeters } from "@/lib/geo";
import { useT } from "@/lib/i18n/client";
import { useSiteLook } from "@/lib/site-look";
import type { JobSite } from "@/lib/types";

/**
 * „Wo bist du gerade?" (Stefan, 15.12.2026): Wer ohne Einsatz im Plan startet,
 * gerade die Leitung selbst, bekommt das nächste eigene Objekt vorgeschlagen.
 * Ein Tipp startet dort. Stimmt es nicht, steht die ganze Liste nach Entfernung
 * darunter. Dasselbe Blatt ändert auch das Objekt einer laufenden Schicht.
 * App: SitePickSheet in HomeView.swift.
 */
const NEAR = 400;

export default function StartPlace({ open, mode, sites, current, onClose, onPick }: {
  open: boolean;
  mode: "start" | "change";
  sites: JobSite[];
  /** Objekt der laufenden Schicht (nur beim Ändern). */
  current?: string;
  onClose: () => void;
  /** null = ohne Objekt. `go`: die Taste „Schicht hier starten". Sonst ist es nur gewählt. */
  onPick: (name: string | null, go: boolean) => void;
}) {
  const { t } = useT();
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);
  const [looking, setLooking] = useState(false);
  const [q, setQ] = useState("");
  const round = useRef(0);

  useEffect(() => {
    if (!open) return;
    const me = ++round.current;
    setQ("");
    setHere(null);
    setLooking(true);
    void getGeoForStart()
      .catch(() => undefined)
      .then((g) => {
        if (me !== round.current) return;
        setHere(g ? { lat: g.lat, lng: g.lng } : null);
        setLooking(false);
      });
  }, [open]);

  const list = useMemo(() => {
    const rows = sites.map((s) => ({ s, m: here && typeof s.lat === "number" && typeof s.lng === "number" && (s.lat || s.lng) ? distanceMeters(here, s) : null }));
    return rows.sort((a, b) => (a.m ?? 1e12) - (b.m ?? 1e12) || a.s.name.localeCompare(b.s.name));
  }, [sites, here]);
  const best = list[0]?.m != null && list[0].m <= NEAR ? list[0] : null;
  const w = q.trim().toLowerCase();
  const rest = list.filter((r) => (w ? `${r.s.name} ${r.s.address || ""}`.toLowerCase().includes(w) : r !== best));
  const far = (m: number) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toLocaleString("de-DE", { maximumFractionDigits: m < 10000 ? 1 : 0 })} km`);

  return (
    <Sheet open={open} onClose={onClose} label={t(mode === "change" ? "wo.change" : "wo.title")}>
      <div className="wp-sheet">
        <h2 className="pr-14">{t(mode === "change" ? "wo.change" : "wo.title")}</h2>
        <p className="wp-sub">{looking ? t("wo.looking") : best ? t("wo.found") : here ? t("wo.far") : t("wo.noGeo")}</p>

        {looking ? (
          <div className="wp-radar" aria-hidden><i /><i /><i /><b /></div>
        ) : best && !w ? (
          <Best name={best.s.name} address={best.s.address} dist={t("wo.away", { d: far(best.m!) })} go={t(mode === "change" ? "wo.take" : "wo.start")} onPick={() => onPick(best.s.name, true)} />
        ) : null}

        {!looking && best && !w && rest.length > 0 && <p className="wp-or">{t("wo.other")}</p>}
        {!looking && sites.length > 6 && <input type="search" className="wp-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("wo.search")} aria-label={t("wo.search")} />}
        {!looking && (
          <ul className="wp-rows">
            {rest.map(({ s, m }) => (
              <li key={s.id}>
                <button type="button" onClick={() => onPick(s.name, false)} aria-current={s.name === current || undefined}>
                  <ObjectIcon name={s.name} size={46} />
                  <span><b>{s.name}</b>{s.address}</span>
                  <em>{s.name === current ? t("wo.now") : m != null ? far(m) : ""}</em>
                </button>
              </li>
            ))}
          </ul>
        )}
        {!looking && mode === "start" && <button type="button" className="wp-none" onClick={() => onPick(null, true)}>{t("wo.without")}</button>}
      </div>
    </Sheet>
  );
}

function Best({ name, address, dist, go, onPick }: { name: string; address?: string; dist: string; go: string; onPick: () => void }) {
  const look = useSiteLook(name);
  return (
    <div className="wp-best" style={{ ["--obj" as string]: look.color }}>
      <div className="wp-best-top">
        <ObjectIcon name={name} size={64} onColor mark />
        <span><b>{name}</b>{address}</span>
        <em>{dist}</em>
      </div>
      <button type="button" onClick={onPick}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 4.9v14.2a1 1 0 0 0 1.53.85l11.2-7.1a1 1 0 0 0 0-1.7L9.53 4.05A1 1 0 0 0 8 4.9z" /></svg>
        {go}
      </button>
    </div>
  );
}
