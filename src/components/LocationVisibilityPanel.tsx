"use client";

import { useCallback, useEffect, useState } from "react";
import { WordLoader } from "./Logo";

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
  { id: "team", title: "Mein Team", text: "Kolleginnen und Kollegen sehen während meiner Schicht, an welchem Objekt ich bin." },
  { id: "admin", title: "Nur mein Admin", text: "Nur der Admin sieht, wo ich bin. Kolleginnen sehen nur „im Einsatz“." },
  { id: "none", title: "Niemand", text: "Kein Live-Standort. Nur der Start-Ort beim Schichtstart wird erfasst." },
];
const SHORT: Record<Vis, string> = { team: "Mein Team", admin: "Nur Admin", none: "Niemand" };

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

  return (
    <div className="mt-6 flex flex-col gap-5">
      {/* Was gerade gilt — offen, in normaler Größe. */}
      <section
        className={`lv-status rounded-[24px] p-5 ${liveOn && stand.approved ? "is-live" : ""}`}
        role="status"
      >
        <p className="flex items-start gap-2.5 text-[17px] font-bold leading-snug tracking-tight">
          <span
            aria-hidden
            className="mt-[7px] inline-block h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ background: liveOn && stand.approved ? "var(--color-live)" : "var(--color-faint)" }}
          />
          {stand.sentence}
        </p>
      </section>

      {/* (a) Live-Standort an/aus */}
      <section className="rounded-card bg-white p-5 card-soft">
        <div className="flex items-center gap-4">
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-bold tracking-tight">Live-Standort in der Schicht</span>
            <span className="mt-1 block text-[15px] font-semibold leading-snug text-soft">
              Nur während einer laufenden Schicht. Mit dem Ende der Schicht hört er auf.
            </span>
          </span>
          <button
            role="switch"
            aria-checked={stand.optIn}
            aria-label="Live-Standort während der Schicht"
            onClick={() => void toggleLive(!stand.optIn)}
            disabled={busy}
            className={`relative h-[34px] w-[58px] shrink-0 rounded-full transition-colors duration-200 disabled:opacity-60 ${liveOn ? "bg-live" : "bg-[#c9c9ce] dark:bg-[#1b2742]"}`}
          >
            <span className={`absolute top-[3px] h-7 w-7 rounded-full bg-white shadow-[0_2px_6px_rgb(0_0_0/.28)] transition-all duration-200 ${liveOn ? "left-[27px]" : "left-[3px]"}`} />
          </button>
        </div>
      </section>

      {/* (b) Wer darf es sehen — die drei Stufen */}
      {!stand.solo && (
        <section className="rounded-card bg-white p-5 card-soft" aria-label="Wer darf meinen Standort sehen">
          <h3 className="text-[17px] font-bold tracking-tight">Wer darf es sehen?</h3>
          <div className="mt-3 flex flex-col gap-2" role="radiogroup">
            {OPTIONS.map((o) => {
              const on = stand.visibility === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={busy}
                  onClick={() => void choose(o.id)}
                  className={`lv-opt flex w-full items-start gap-3.5 rounded-[20px] p-4 text-left transition active:scale-[0.99] ${on ? "is-on" : ""}`}
                >
                  <span
                    aria-hidden
                    className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full transition-colors"
                    style={{ background: on ? "var(--color-ink)" : "transparent", boxShadow: on ? "none" : "inset 0 0 0 2px var(--color-faint)" }}
                  >
                    {on && <span className="block h-2.5 w-2.5 rounded-full bg-paper" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[16px] font-bold tracking-tight">{o.title}</span>
                    <span className="mt-0.5 block text-[15px] font-semibold leading-snug text-soft">{o.text}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {!stand.chosen && stand.companyDefault && (
            <p className="mt-3 text-[15px] font-semibold text-soft">
              Du hast noch nicht gewählt. Es gilt die Voreinstellung deiner Firma.
            </p>
          )}
          {stand.history.length > 0 && (
            <ul className="mt-4 flex flex-col gap-1.5">
              {stand.history.slice(0, 3).map((h) => (
                <li key={h.at} className="text-[14.5px] font-semibold leading-snug text-soft">
                  {when(h.at)}: {h.summary}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Admin: Standort beim Schichtstart verlangen (Stefan, 22.12.2026). */}
      {stand.isAdmin && <StartRule />}

      {/* Admin: Voreinstellung + Info, was jede Person gewählt hat. */}
      {stand.isAdmin && (
        <section className="rounded-card bg-white p-5 card-soft" aria-label="Voreinstellung für neue Mitglieder">
          <h3 className="text-[17px] font-bold tracking-tight">Voreinstellung für neue Mitglieder</h3>
          <p className="mt-1 text-[15px] font-semibold leading-snug text-soft">
            Gilt nur, bis jemand selbst wählt. Eine eigene Wahl änderst du nie.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5 rounded-full bg-fill p-1" role="radiogroup">
            {(["team", "admin", "none"] as Vis[]).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={stand.companyDefault === v}
                disabled={busy}
                onClick={() => void setDefault(v)}
                className={`h-9 flex-1 rounded-full px-3 text-[14.5px] font-semibold transition ${stand.companyDefault === v ? "team-seg-on" : "text-soft"}`}
              >
                {SHORT[v]}
              </button>
            ))}
          </div>
          {stand.members.length > 0 && (
            <ul className="mt-4 flex flex-col gap-1">
              {stand.members.map((m) => (
                <li key={m.email} className="flex items-center gap-3 py-1.5">
                  <span className="min-w-0 flex-1 truncate text-[15.5px] font-bold tracking-tight">{m.name}</span>
                  <span
                    className="inline-flex h-8 shrink-0 items-center rounded-full px-3 text-[14.5px] font-semibold"
                    style={{ background: "color-mix(in srgb, var(--color-ink) 6%, transparent)" }}
                  >
                    {SHORT[m.visibility]}
                    {!m.chosen ? " (Vorgabe)" : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {error && <p className="text-[15px] font-semibold text-danger">{error}</p>}
    </div>
  );
}

/** Regel der Firma: Angestellte starten nur mit erlaubtem Standort. Vorgabe an, die Leitung kann sie abschalten. */
function StartRule() {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void fetch("/api/company", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { company?: { locationRequired?: boolean } | null } | null) => setOn(d?.company ? d.company.locationRequired !== false : null))
      .catch(() => setOn(null));
  }, []);
  if (on === null) return null;
  const set = async (v: boolean) => {
    setBusy(true);
    setFailed(false);
    setOn(v);
    const r = await fetch("/api/company", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "update", locationRequired: v }) }).catch(() => null);
    if (!r?.ok) { setOn(!v); setFailed(true); }
    setBusy(false);
  };
  return (
    <section className="rounded-card bg-white p-5 card-soft" aria-label="Standort beim Schichtstart">
      <div className="flex items-center gap-4">
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-bold tracking-tight">Standort beim Schichtstart verlangen</span>
          <span className="mt-1 block text-[15px] font-semibold leading-snug text-soft">
            Angestellte starten eine Schicht nur mit erlaubtem Standort. Erfasst wird ein Punkt beim Start und einer beim Ende, kein Verlauf.
          </span>
        </span>
        <button
          role="switch"
          aria-checked={on}
          aria-label="Standort beim Schichtstart verlangen"
          onClick={() => void set(!on)}
          disabled={busy}
          className={`relative h-[34px] w-[58px] shrink-0 rounded-full transition-colors duration-200 disabled:opacity-60 ${on ? "bg-live" : "bg-[#c9c9ce] dark:bg-[#1b2742]"}`}
        >
          <span className={`absolute top-[3px] h-7 w-7 rounded-full bg-white shadow-[0_2px_6px_rgb(0_0_0/.28)] transition-all duration-200 ${on ? "left-[27px]" : "left-[3px]"}`} />
        </button>
      </div>
      {failed && <p className="mt-3 text-[15px] font-semibold text-danger">Speichern hat nicht geklappt. Bitte noch einmal.</p>}
    </section>
  );
}
