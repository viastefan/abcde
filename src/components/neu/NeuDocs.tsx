"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import SiteIcon from "@/components/site/SiteIcon";
import s from "./docs.module.css";

/**
 * Docs-Start im Entwurf /neu (Stefan, 31.12.2026: „wie stundello.com/docs, nur moderner"): Frage als Überschrift, ein Suchfeld, das sofort filtert,
 * die Kollektionen als ruhige Karten und drei oft gelesene Artikel. Inhalt und Ziele sind die der bestehenden Docs (lib/docs.ts); die Artikel selbst bleiben die alten Seiten.
 */
export type DocsGruppe = { id: string; titel: string; satz: string; seiten: { slug: string; titel: string; satz: string }[] };
const ICO: Record<string, string> = { start: "home", aven: "nello", umzug: "dokumente", alltag: "aufgaben", planung: "kalender", marktplatz: "objekte", betrieb: "team", technik: "schluessel", hilfe: "glocke" };
const OFT = ["erste-schritte", "schicht-starten", "plaene-mit-aven"];

export default function NeuDocs({ gruppen }: { gruppen: DocsGruppe[] }) {
  const [q, setQ] = useState("");
  const alle = useMemo(() => gruppen.flatMap((g) => g.seiten.map((p) => ({ ...p, gruppe: g.titel }))), [gruppen]);
  const wort = q.trim().toLowerCase();
  const treffer = wort ? alle.filter((p) => `${p.titel} ${p.satz} ${p.gruppe}`.toLowerCase().includes(wort)).slice(0, 12) : [];
  const oft = OFT.map((x) => alle.find((p) => p.slug === x)).filter((p): p is (typeof alle)[number] => !!p);
  const zeile = (p: (typeof alle)[number]) => (
    <Link key={p.slug} prefetch={false} href={`/docs/${p.slug}`} className={s.zeile}>
      <span><b>{p.titel}</b><small>{p.satz}</small></span><em>{p.gruppe}</em>
    </Link>
  );
  return (
    <section className={s.docs}>
      <span className="hero-rauch" aria-hidden><i /><i /></span>
      <div className={s.kopf}>
        <h1>Wie können wir helfen?</h1>
        <p>{alle.length} Artikel in {gruppen.length} Kollektionen</p>
        <label className={s.suche}>
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden><circle cx="9" cy="9" r="5.5" /><path d="m13.2 13.2 3.3 3.3" /></svg>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nach Artikeln suchen" aria-label="Nach Artikeln suchen" autoComplete="off" />
        </label>
      </div>
      {wort ? (
        <div className={s.innen}>
          <h2>{treffer.length === 0 ? "Nichts gefunden" : treffer.length === 1 ? "1 Artikel" : `${treffer.length} Artikel`}</h2>
          {treffer.length > 0 ? <div className={s.zeilen}>{treffer.map(zeile)}</div> : <p className={s.leer}>Versuch ein anderes Wort, oder frag Nello unten rechts.</p>}
        </div>
      ) : (
        <div className={s.innen}>
          <h2>Alle Kollektionen</h2>
          <div className={s.karten}>
            {gruppen.map((g) => (
              <Link key={g.id} prefetch={false} href={`/docs/kollektion/${g.id}`} className={s.karte}>
                <span className={s.bild}><SiteIcon name={ICO[g.id] ?? "home"} size={34} /></span>
                <b>{g.titel}</b>
                <span>{g.satz}</span>
                <small>{g.seiten.length === 1 ? "1 Artikel" : `${g.seiten.length} Artikel`}</small>
              </Link>
            ))}
          </div>
          <h2>Oft gelesen</h2>
          <div className={s.zeilen}>{oft.map(zeile)}</div>
        </div>
      )}
    </section>
  );
}
