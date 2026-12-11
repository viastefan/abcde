"use client";

import { useState } from "react";
import Sheet from "./Sheet";

/**
 * Firma anlegen / Einladung nutzen (11.12.2026, Korrektur 04:08):
 * KEIN Auto-Popup — das Sheet öffnet erst per Tipp auf die „Los geht's"-
 * Karte. Typeform-Ablauf: eine Frage pro Schritt, große Auswahl-
 * Buttons, ruhiger Fortschritt. Schritte: Name → Branche → Teamgröße
 * → fertig. Beitreten: Code eingeben. Nach Erfolg meldet die Komponente
 * „schifta:company-changed", die Shell lädt den Firmen-Stand neu.
 */
const INDUSTRIES = ["Reinigung", "Handwerk", "Pflege", "Gastro", "Büro", "Sonstiges"];
const TEAM_SIZES = ["Nur ich", "2–5", "6–15", "16+"];

export default function CompanySetupSheet({
  open,
  mode,
  isLead,
  onClose,
}: {
  open: boolean;
  mode: "create" | "join";
  isLead: boolean;
  onClose: () => void;
}) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [teamSize, setTeamSize] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  function close() {
    onClose();
    setTimeout(() => {
      setStep(0);
      setError("");
      setDone(false);
    }, 250);
  }

  async function create(size: string) {
    setBusy(true);
    setError("");
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create", name: name.trim(), industry, teamSize: size }),
    }).catch(() => null);
    if (res?.ok) {
      setDone(true);
      window.dispatchEvent(new Event("schifta:company-changed"));
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setError(data.error || "Hat nicht geklappt.");
    }
    setBusy(false);
  }

  async function join() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "join", code: code.trim() }),
    }).catch(() => null);
    if (res?.ok) {
      setDone(true);
      window.dispatchEvent(new Event("schifta:company-changed"));
    } else {
      setError("Dieser Code gehört zu keiner Firma.");
    }
    setBusy(false);
  }

  const bigBtn =
    "w-full rounded-2xl bg-fill px-5 py-4 text-left text-[17px] font-semibold tracking-tight transition hover:bg-line/60 active:scale-[0.99]";
  const primaryBtn =
    "w-full rounded-full bg-primary px-5 py-3.5 text-base font-semibold text-white transition hover:bg-primary/85 disabled:opacity-50";

  return (
    <Sheet open={open} onClose={close} label={mode === "create" ? "Firma anlegen" : "Einladung nutzen"}>
      {done ? (
        <div className="py-6 text-center">
          <p className="text-title font-bold tracking-tight">Fertig.</p>
          <p className="mt-2 text-[15px] text-soft">{mode === "create" ? "Deine Firma ist angelegt." : "Du bist der Firma beigetreten."}</p>
          <button onClick={close} className={`${primaryBtn} mt-6`}>
            Los geht&apos;s
          </button>
        </div>
      ) : mode === "join" ? (
        <div>
          <h3 className="text-title font-bold tracking-tight">Einladung nutzen</h3>
          <p className="mt-2 text-[15px] text-soft">Code von deinem Admin eingeben.</p>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Code, z. B. K7P2QX"
            autoCapitalize="characters"
            className="mt-5 w-full rounded-2xl bg-fill px-4 py-3.5 text-base uppercase outline-none placeholder:normal-case placeholder:text-faint focus:ring-2 focus:ring-primary/60"
            aria-label="Einladungs-Code"
          />
          {error && <p className="mt-2 text-sm text-danger">{error}</p>}
          <button onClick={join} disabled={busy || !code.trim()} className={`${primaryBtn} mt-5`}>
            Beitreten
          </button>
          <button onClick={close} className="mt-3 w-full py-2 text-sm font-medium text-faint">
            Abbrechen
          </button>
        </div>
      ) : !isLead ? (
        <div>
          <h3 className="text-title font-bold tracking-tight">Firma anlegen</h3>
          <p className="mt-2 text-[15px] leading-[1.5] text-soft">
            Firmen legt ein Admin an. Bist du Mitarbeiter, nutze deine Einladung.
          </p>
          <button onClick={close} className="mt-5 w-full py-2 text-sm font-medium text-faint">
            Abbrechen
          </button>
        </div>
      ) : (
        <div>
          {/* Ruhiger Fortschritt: Schritt x von 3 */}
          <p className="text-[13px] font-medium text-faint">Schritt {step + 1} von 3</p>
          {step === 0 && (
            <>
              <h3 className="mt-2 text-title font-bold tracking-tight">Wie heißt deine Firma?</h3>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Firmenname"
                autoFocus
                className="mt-5 w-full rounded-2xl bg-fill px-4 py-3.5 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/60"
                aria-label="Firmenname"
              />
              {error && <p className="mt-2 text-sm text-danger">{error}</p>}
              <button onClick={() => name.trim() && setStep(1)} disabled={!name.trim()} className={`${primaryBtn} mt-5`}>
                Weiter
              </button>
            </>
          )}
          {step === 1 && (
            <>
              <h3 className="mt-2 text-title font-bold tracking-tight">Welche Branche?</h3>
              <div className="mt-5 flex flex-col gap-2">
                {INDUSTRIES.map((i) => (
                  <button
                    key={i}
                    className={bigBtn}
                    onClick={() => {
                      setIndustry(i);
                      setStep(2);
                    }}
                  >
                    {i}
                  </button>
                ))}
              </div>
            </>
          )}
          {step === 2 && (
            <>
              <h3 className="mt-2 text-title font-bold tracking-tight">Wie groß ist dein Team?</h3>
              <div className="mt-5 flex flex-col gap-2">
                {TEAM_SIZES.map((t) => (
                  <button
                    key={t}
                    className={bigBtn}
                    disabled={busy}
                    onClick={() => {
                      setTeamSize(t);
                      void create(t);
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {error && <p className="mt-2 text-sm text-danger">{error}</p>}
            </>
          )}
          <button onClick={close} className="mt-4 w-full py-2 text-sm font-medium text-faint">
            Abbrechen
          </button>
        </div>
      )}
    </Sheet>
  );
}
