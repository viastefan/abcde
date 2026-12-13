"use client";

/**
 * Tarife (Stefan, 13.12.2026: „Tarife statt Preise, viel moderner, viel
 * weniger Text, in verschiedene Container"). Drei Karten mit eigenem
 * Charakter: Free als ruhige Fläche, Plus leicht blau, Ultra als tiefe
 * Farbfläche. Je Karte nur Name, Preis, ein Satz und drei kurze Stichworte.
 * Preise kommen aus lib/tarif.ts (eine Stelle). Gemeinsam genutzt vom
 * Tarif-Pop-up (Sidebar) und von Einstellungen › Tarife.
 */
import { useCallback, useEffect, useState } from "react";
import ChurnAsk, { type ChurnValue } from "./ChurnAsk";
import { TARIFE, euro, proKopf, tarifIdOf, ultraRabattFuer, type TarifId } from "@/lib/tarif";

const KURZ: Record<TarifId, { satz: string; punkte: string[] }> = {
  free: { satz: "Für den Start.", punkte: ["Schichten", "Aufgaben", "Zeiten"] },
  team: { satz: "Für wachsende Betriebe.", punkte: ["KI", "Planung", "Konnektoren"] },
  ultra: { satz: "Der Betrieb plant sich selbst.", punkte: ["KI plant", "Auto-Einteilung", "Ersatz"] },
};

type Stand = { tarif: TarifId; isOwner: boolean; ultraJemals?: boolean; ultraRabattProzent?: number };

const STUFE: Record<TarifId, number> = { free: 0, team: 1, ultra: 2 };

export default function TarifCards({ active = true }: { active?: boolean }) {
  const [stand, setStand] = useState<Stand | null>(null);
  const [busy, setBusy] = useState<TarifId | null>(null);
  const [note, setNote] = useState("");
  const [asking, setAsking] = useState(false);
  const [churn, setChurn] = useState<ChurnValue>({ reason: "", note: "" });

  const load = useCallback(async () => {
    const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const d = await res.json().catch(() => null);
    if (d?.company) {
      setStand({
        tarif: tarifIdOf(d.company),
        isOwner: Boolean(d.isOwner),
        ultraJemals: d.company.ultraJemals,
        ultraRabattProzent: d.company.ultraRabattProzent,
      });
    }
  }, []);

  useEffect(() => {
    if (active) {
      setNote("");
      void load();
    }
  }, [active, load]);

  async function wechseln(ziel: TarifId) {
    setBusy(ziel);
    setNote("");
    const res = await fetch("/api/company/tarif", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ziel === "free" ? { tarif: ziel, reason: churn.reason, reasonNote: churn.note } : { tarif: ziel }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => null) : null;
    setBusy(null);
    if (res?.ok) {
      setAsking(false);
      setChurn({ reason: "", note: "" });
      setNote(ziel === "free" ? "Zurück auf Free. Deine Daten bleiben." : `${TARIFE[ziel].name} ist aktiv.`);
      void load();
    } else {
      setNote(d?.error || "Das hat nicht geklappt. Bitte noch einmal.");
    }
  }

  const aktuell: TarifId = stand?.tarif ?? "free";
  const darfWechseln = stand === null || stand.isOwner;

  return (
    <div>
      <div className="tc2-grid">
        {(Object.keys(TARIFE) as TarifId[]).map((id) => {
          const aktiv = aktuell === id;
          const upgrade = STUFE[id] > STUFE[aktuell];
          const voll = proKopf(id);
          const rabatt = id === "ultra" && aktuell !== "ultra" ? ultraRabattFuer(stand) : id === "ultra" ? stand?.ultraRabattProzent || 0 : 0;
          const preis = voll === null ? 0 : rabatt ? Math.round(voll * (100 - rabatt)) / 100 : voll;
          return (
            <section key={id} className={`tc2 tc-${id} ${aktiv ? "is-active" : ""}`} style={{ ["--i" as string]: STUFE[id] }}>
              {id === "ultra" && <span aria-hidden className="tc-glow" />}
              <div className="relative flex items-center justify-between gap-3">
                <h3 className="tc2-name">{TARIFE[id].name}</h3>
                {aktiv ? (
                  <span className="tc-badge">
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                      <path d="M2.5 6.2 5 8.6 9.6 3.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Aktiv
                  </span>
                ) : id === "team" ? (
                  <span className="tc-badge">Beliebt</span>
                ) : null}
              </div>
              <p className="tc2-satz relative">{KURZ[id].satz}</p>
              <div className="tc2-pricebox relative">
                <span className="tc2-price">{euro(preis).replace(/\s?€$/, "")}</span>
                <span className="tc2-cur">
                  <b>€</b>
                  {voll !== null ? <span>pro Kopf im Monat</span> : <span>für immer</span>}
                </span>
              </div>
              {rabatt > 0 && voll !== null && aktuell !== "ultra" && (
                <p className="tc-was relative">
                  statt <s>{euro(voll)}</s>, du sparst {rabatt} %
                </p>
              )}
              <ul className="tc2-list relative">
                {TARIFE[id].features.slice(0, 4).map((p) => (
                  <li key={p}>
                    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
                      <path d="M4 9.4 7.4 12.6 14 5.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
              {upgrade && darfWechseln && (
                <button
                  type="button"
                  onClick={() => void wechseln(id)}
                  disabled={busy !== null}
                  className="tc-btn tc2-btn relative w-full rounded-full font-bold transition active:scale-[0.98] disabled:opacity-50"
                >
                  {busy === id ? "Einen Moment …" : `Zu ${TARIFE[id].name} wechseln`}
                </button>
              )}
              {upgrade && !darfWechseln && <p className="tc2-satz relative mt-5">Den Wechsel macht dein Admin.</p>}
            </section>
          );
        })}
      </div>
      {stand?.isOwner && stand.tarif !== "free" && !asking && (
        <button
          type="button"
          onClick={() => setAsking(true)}
          disabled={busy !== null}
          className="mx-auto mt-4 block py-2 text-[14px] font-semibold text-soft transition hover:text-ink disabled:opacity-50"
        >
          Zu Free wechseln
        </button>
      )}
      {stand?.isOwner && stand.tarif !== "free" && asking && (
        <div className="mt-6 px-1 animate-rise">
          <ChurnAsk value={churn} onChange={setChurn} />
          <button
            type="button"
            onClick={() => void wechseln("free")}
            disabled={busy !== null}
            className="mt-5 w-full rounded-full bg-ink py-3 text-[15px] font-bold text-paper transition active:scale-[0.99] disabled:opacity-50"
          >
            {busy === "free" ? "Einen Moment …" : "Zu Free wechseln"}
          </button>
          <button
            type="button"
            onClick={() => {
              setAsking(false);
              setChurn({ reason: "", note: "" });
            }}
            className="mt-1 block w-full py-2.5 text-[14.5px] font-semibold text-soft transition hover:text-ink"
          >
            {TARIFE[aktuell].name} behalten
          </button>
        </div>
      )}
      {note && <p className="mt-3 text-center text-[15px] font-semibold text-ink">{note}</p>}
    </div>
  );
}
