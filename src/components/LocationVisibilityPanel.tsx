"use client";

import { useCallback, useEffect, useState } from "react";
import { WordLoader } from "./Logo";
import css from "./standort.module.css";

/**
 * Standort — eigene Wahl (Team-Paket, 13.12.2026, Master-Prompt §3.2).
 * Zwei getrennte Dinge, getrennt erklärt:
 *   (a) Live-Standort während der Schicht an/aus (Basis: aus)
 *   (b) wer ihn sehen darf: Mein Team / Nur mein Admin / Niemand
 * Oben steht immer offen, was gerade gilt. Jede Änderung wird mit
 * Zeitpunkt protokolliert (Server, /api/location-visibility).
 * Admins setzen zusätzlich die Voreinstellung für neue Mitglieder —
 * fremde Wahlen sehen sie nur, ändern können sie sie nicht.
 */

type Vis = "team" | "admin" | "none";
type Stand = {
  solo: boolean;
  visibility: Vis;
  chosen: boolean;
  optIn: boolean;
  approved: boolean;
  sentence: string;
  companyDefault: Vis | null;
  isAdmin: boolean;
  history: { at: string; summary: string }[];
  members: { name: string; email: string; visibility: Vis; chosen: boolean }[];
};

const OPTIONS: { id: Vis; title: string; text: string }[] = [
  { id: "team", title: "Mein Team", text: "Das Team sieht während der Schicht, an welchem Objekt du bist." },
  { id: "admin", title: "Nur die Leitung", text: "Nur die Leitung sieht, wo du bist. Das Team sieht „im Einsatz“." },
  { id: "none", title: "Niemand", text: "Kein Live-Standort. Erfasst werden nur einzelne Punkte: Start, Pause, Ende, Fotos und Notizen." },
];
const SHORT: Record<Vis, string> = { team: "Team", admin: "Leitung", none: "Niemand" };

function when(iso: string): string {
  return new Date(iso).toLocaleString("de-DE", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Berlin",
  });
}

export default function LocationVisibilityPanel() {
  const [stand, setStand] = useState<Stand | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/location-visibility", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setStand(await res.json());
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function choose(v: Vis) {
    if (!stand || busy) return;
    setBusy(true);
    setError("");
    const res = await fetch("/api/location-visibility", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visibility: v }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) setError("Speichern hat nicht geklappt.");
    await load();
  }

  async function toggleLive(next: boolean) {
    if (!stand || busy) return;
    setBusy(true);
    setError("");
    // Einschalten bei „Niemand": zuerst auf die vorsichtigste Stufe stellen,
    // sonst wäre der Schalter tot (Stefan, 15.12.2026: „geht noch nicht").
    if (next && stand.visibility === "none" && !stand.solo) {
      await fetch("/api/location-visibility", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility: "admin" }),
      }).catch(() => null);
    }
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ liveLocationOptIn: next }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) setError("Speichern hat nicht geklappt.");
    // Die Uhr-Ansicht liest den Schalter beim nächsten Öffnen neu.
    window.dispatchEvent(new CustomEvent("schifta:live-optin", { detail: next }));
    await load();
  }

  async function setDefault(v: Vis) {
    setBusy(true);
    setError("");
    const res = await fetch("/api/location-visibility", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyDefault: v }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) setError("Speichern hat nicht geklappt.");
    await load();
  }

  if (!stand) return <div className="mt-6"><WordLoader size={26} /></div>;

  const liveOn = stand.optIn && stand.visibility !== "none";
  const shown = OPTIONS.find((o) => o.id === stand.visibility) || OPTIONS[2];

  return (
    <div className={css.wrap}>
      {/* Was gerade gilt: ein Satz. */}
      <p className={css.stand} data-live={liveOn && stand.approved} role="status"><i aria-hidden />{stand.sentence}</p>

      <section className={css.karte}>
        <div className={css.zeile}>
          <span>
            <b>Live-Standort in der Schicht</b>
            <em>Nur solange die Schicht läuft.</em>
          </span>
          <Schalter on={stand.optIn} live={liveOn} busy={busy} label="Live-Standort während der Schicht" onChange={() => void toggleLive(!stand.optIn)} />
        </div>
        {!stand.solo && (
          <div className={css.block}>
            <b>Wer sieht ihn?</b>
            <Wahl value={stand.visibility} busy={busy} label="Wer darf meinen Standort sehen" options={(["team", "admin", "none"] as Vis[]).map((v) => ({ id: v, text: SHORT[v] }))} onPick={(v) => void choose(v)} />
            <em>{shown.text}{!stand.chosen && stand.companyDefault ? " Das ist die Vorgabe deiner Firma, du kannst sie ändern." : ""}</em>
          </div>
        )}
      </section>

      {stand.isAdmin && (
        <>
          <h3 className={css.kopf}>Für die ganze Firma</h3>
          <section className={css.karte}>
            <StartRule />
            <div className={css.block}>
              <b>Vorgabe für neue Mitglieder</b>
              <Wahl value={stand.companyDefault || "none"} busy={busy} label="Voreinstellung für neue Mitglieder" options={(["team", "admin", "none"] as Vis[]).map((v) => ({ id: v, text: SHORT[v] }))} onPick={(v) => void setDefault(v)} />
              <em>Gilt nur, bis jemand selbst wählt.</em>
            </div>
          </section>
          {stand.members.length > 0 && (
            <details className={css.mehr}>
              <summary>Was das Team gewählt hat<span>{stand.members.length}</span></summary>
              <ul>
                {stand.members.map((m) => (
                  <li key={m.email}><span>{m.name}</span><em>{SHORT[m.visibility]}{!m.chosen ? " (Vorgabe)" : ""}</em></li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}

      {stand.history.length > 0 && (
        <details className={css.mehr}>
          <summary>Meine letzten Änderungen</summary>
          <ul>
            {stand.history.slice(0, 5).map((h) => (
              <li key={h.at}><span>{h.summary}</span><em>{when(h.at)}</em></li>
            ))}
          </ul>
        </details>
      )}

      {error && <p className={css.fehler} role="alert">{error}</p>}
    </div>
  );
}

function Schalter({ on, live, busy, label, onChange }: { on: boolean; live?: boolean; busy: boolean; label: string; onChange: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onChange} disabled={busy} className={css.schalter} data-on={live ?? on}>
      <i />
    </button>
  );
}

function Wahl<T extends string>({ value, options, busy, label, onPick }: { value: T; options: { id: T; text: string }[]; busy: boolean; label: string; onPick: (v: T) => void }) {
  const at = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div className={css.wahl} role="radiogroup" aria-label={label} style={{ "--n": options.length, "--at": at } as React.CSSProperties}>
      <i aria-hidden />
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} disabled={busy} onClick={() => onPick(o.id)}>{o.text}</button>
      ))}
    </div>
  );
}

/**
 * Wo eine Schicht starten darf (lib/startgate, Stefan 29.12.2026): nur am Objekt, bis 1 km oder überall.
 * Eine Wahl statt des alten Schalters. Erfasst wird ein Punkt beim Start und einer beim Ende, kein Verlauf.
 */
type Rule = "objekt" | "km" | "frei";
const RULES: { id: Rule; text: string; hint: string }[] = [
  { id: "objekt", text: "Am Objekt", hint: "Die Schicht startet nur direkt am Objekt. Wer weiter weg ist, fragt dich nach einer Freigabe." },
  { id: "km", text: "Bis 1 km", hint: "Die Schicht startet im Umkreis von einem Kilometer. Wer weiter weg ist, fragt dich nach einer Freigabe." },
  { id: "frei", text: "Überall", hint: "Die Schicht startet überall. Ein Start weit weg vom Objekt wird nur markiert." },
];
function StartRule() {
  const [rule, setRule] = useState<Rule | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void fetch("/api/company", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { company?: { startRule?: Rule; locationRequired?: boolean } | null } | null) => setRule(d?.company ? d.company.startRule || (d.company.locationRequired === false ? "frei" : "km") : null))
      .catch(() => setRule(null));
  }, []);
  if (rule === null) return null;
  const set = async (v: Rule) => {
    if (v === rule) return;
    const before = rule;
    setBusy(true);
    setFailed(false);
    setRule(v);
    const r = await fetch("/api/company", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "update", startRule: v }) }).catch(() => null);
    if (!r?.ok) { setRule(before); setFailed(true); }
    setBusy(false);
  };
  return (
    <div className={css.block} data-erst>
      <b>Wo eine Schicht starten darf</b>
      <Wahl value={rule} busy={busy} label="Wo eine Schicht starten darf" options={RULES.map((r) => ({ id: r.id, text: r.text }))} onPick={(v) => void set(v)} />
      <em>{RULES.find((r) => r.id === rule)?.hint}</em>
      {failed && <p className={css.fehler} role="alert">Speichern hat nicht geklappt. Bitte noch einmal.</p>}
    </div>
  );
}
