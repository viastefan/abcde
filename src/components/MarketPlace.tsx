"use client";

/** Ort suchen (Postleitzahl oder Name), für Profil und Auftrag. */
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";

export type PlacePick = { zip: string; city: string };

export default function MarketPlace({ value, onPick }: { value: PlacePick | null; onPick: (p: PlacePick | null) => void }) {
  const { t } = useT();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<(PlacePick & { state: string })[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) return setHits([]);
    const i = window.setTimeout(() => void fetch(`/api/market?places=${encodeURIComponent(q)}`).then((r) => r.json()).then((d) => setHits(d.places || [])).catch(() => undefined), 180);
    return () => window.clearTimeout(i);
  }, [q]);
  if (value) return <button type="button" className="mk-place" onClick={() => onPick(null)}><b>{value.city}</b><span>{value.zip}</span><em>{t("mk.change")}</em></button>;
  return (
    <div className="mk-search">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("mk.placeQ")} aria-label={t("mk.placeQ")} autoComplete="postal-code" autoFocus />
      {hits.length > 0 && <ul>{hits.map((h) => <li key={h.zip + h.city}><button type="button" onClick={() => { onPick({ zip: h.zip, city: h.city }); setQ(""); }}><b>{h.city}</b><span>{[h.zip, h.state].filter(Boolean).join(", ")}</span></button></li>)}</ul>}
    </div>
  );
}
