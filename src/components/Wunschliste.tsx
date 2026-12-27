"use client";

import { useCallback, useEffect, useState } from "react";

/** Wunschliste fürs Team (Stefan, 26.12.2026): was angenommen ist, zuerst; Stand umstellen, die Person wird automatisch benachrichtigt. */
type W = { id: string; nr: string; firma?: string; name: string; text: string; tarif: string; garantie?: boolean; art?: "problem"; technik?: string; status: string; schritt?: string; createdAt: string; shape?: { titel: string; satz: string; bereich: string } | null };
const REITER: [string, string, (w: W) => boolean][] = [
  ["bauen", "Zu bauen", (w) => w.status === "in_arbeit" || (w.status === "eingegangen" && w.schritt === "angenommen")],
  ["pruefen", "Zu prüfen", (w) => w.status === "eingegangen" && (!w.schritt || w.schritt === "pruefung")],
  ["ideen", "Gesammelt", (w) => w.status === "eingegangen" && ["gesammelt", "frage", "gibt_es"].includes(w.schritt || "")],
  ["fertig", "Fertig", (w) => w.status === "live" || w.status === "abgelehnt"],
];
const STAND: Record<string, string> = { in_arbeit: "In Arbeit", live: "Live", abgelehnt: "Nicht geplant" };

export default function Wunschliste() {
  const [alle, setAlle] = useState<W[] | null>(null);
  const [tab, setTab] = useState("bauen");
  const [nein, setNein] = useState<{ id: string; satz: string } | null>(null);
  const [fehler, setFehler] = useState("");
  const laden = useCallback(async () => {
    const d = await fetch("/api/wishes/team", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    if (d?.wuensche) setAlle(d.wuensche); else setFehler(d?.error || "Gerade nicht erreichbar.");
  }, []);
  useEffect(() => { void laden(); }, [laden]);
  async function stand(id: string, ziel: string, satz = "") {
    setFehler("");
    const r = await fetch("/api/wishes/team", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, ziel, satz }) }).catch(() => null);
    if (!r?.ok) return setFehler((await r?.json().catch(() => null))?.error || "Nicht gespeichert.");
    setNein(null);
    void laden();
  }
  const liste = (alle || []).filter(REITER.find((r) => r[0] === tab)![2]).sort((a, b) => Number(b.art === "problem") - Number(a.art === "problem") || Number(Boolean(b.garantie)) - Number(Boolean(a.garantie)) || Number(b.tarif === "ultra") - Number(a.tarif === "ultra") || a.createdAt.localeCompare(b.createdAt));
  return (
    <main className="wl">
      <h1>Wunschliste</h1>
      <div className="wl-tabs" role="tablist">
        {REITER.map(([k, l, f]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}<i>{(alle || []).filter(f).length}</i></button>)}
      </div>
      {fehler && <p className="wl-fehler" role="alert">{fehler}</p>}
      {alle && !liste.length && <p className="wl-leer">Hier ist gerade nichts.</p>}
      <ul>
        {liste.map((w) => (
          <li key={w.id}>
            <div className="wl-kopf"><b>{w.shape?.titel || (w.art === "problem" ? "Problem" : "Wunsch")}</b><code>{w.nr}</code></div>
            <p>{w.text}</p>
            {w.technik && <p className="wl-auftrag" style={{ whiteSpace: "pre-line" }}>{w.technik}</p>}
            {w.shape?.satz && <p className="wl-auftrag">{w.shape.satz}</p>}
            <small>{w.firma}, {w.name}, {w.tarif === "ultra" ? "Ultra" : w.tarif === "team" ? "Plus" : "Free"}{w.garantie ? ", mit Garantie" : ""}, {new Date(w.createdAt).toLocaleDateString("de-DE")}{STAND[w.status] ? `, ${STAND[w.status]}` : ""}</small>
            {nein?.id === w.id ? (
              <div className="wl-nein">
                <textarea rows={2} autoFocus value={nein.satz} onChange={(e) => setNein({ id: w.id, satz: e.target.value })} placeholder="Warum geht es nicht? Der Kunde bekommt genau diesen Satz." />
                <button type="button" disabled={nein.satz.trim().length < 10} onClick={() => void stand(w.id, "abgelehnt", nein.satz)}>Absagen</button>
                <button type="button" className="is-leise" onClick={() => setNein(null)}>Abbrechen</button>
              </div>
            ) : w.status !== "live" && (
              <div className="wl-akt">
                {w.status === "eingegangen" && w.schritt !== "angenommen" && <button type="button" onClick={() => void stand(w.id, "angenommen")}>Annehmen</button>}
                {w.status === "eingegangen" && w.schritt === "angenommen" && <button type="button" onClick={() => void stand(w.id, "in_arbeit")}>In Arbeit</button>}
                {w.status === "in_arbeit" && <button type="button" onClick={() => void stand(w.id, "live")}>Ist live</button>}
                {w.status !== "abgelehnt" && <button type="button" className="is-leise" onClick={() => setNein({ id: w.id, satz: "" })}>Geht nicht</button>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
