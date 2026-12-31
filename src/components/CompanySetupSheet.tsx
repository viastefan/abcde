"use client";

import { useState } from "react";
import Sheet from "./Sheet";
import { WordLoader } from "./Logo";
import SuccessSeal from "./SuccessSeal";

/**
 * Firma anlegen / Einladung nutzen (11.12.2026):
 * KEIN Auto-Popup — das Sheet öffnet erst per Tipp auf die „Los geht's"-
 * Karte. Ablauf in TABS geführt (Stefan, 23:25 Uhr): jeder Schritt mit
 * Text + echtem 3D-Icon, erledigte Schritte per Tipp wieder erreichbar.
 * Schritte: Name → Branche → Teamgröße → Fusion → fertig.
 *
 * P0-FIX (Stefan, 23:25 Uhr — „ab Teamgröße geht nichts mehr"): Der
 * Anlege-Aufruf hängt jetzt an einem Zeitlimit (25 s) mit sauberem
 * Fehler + „Nochmal versuchen" statt endlos deaktivierter Knöpfe;
 * während des Anlegens zeigt der gewählte Knopf seinen Lade-Zustand,
 * und bei Erfolg läuft die IRIS-FUSION (das Projekt entsteht sichtbar
 * im Sheet, danach steht es im Dashboard).
 */
const INDUSTRIES = ["Reinigung", "Handwerk", "Pflege", "Gastro", "Büro", "Sonstiges"];
const TEAM_SIZES = ["Nur ich", "2–5", "6–15", "16+"];
const STEPS = [
  { label: "Firma", icon: "/icons3d/aufgaben.png" },
  { label: "Branche", icon: "/icons3d/kalender.png" },
  { label: "Team", icon: "/icons3d/team.png" },
];

async function postCompany(body: unknown): Promise<{ ok: boolean; data: { error?: string } }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 25_000);
  try {
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: res.ok, data };
  } catch {
    return { ok: false, data: { error: "Keine Verbindung — bitte kurz warten und nochmal versuchen." } };
  } finally {
    clearTimeout(t);
  }
}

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
  const [fusing, setFusing] = useState(false);
  const [done, setDone] = useState(false);

  function close() {
    onClose();
    setTimeout(() => {
      setStep(0);
      setError("");
      setDone(false);
      setFusing(false);
      setBusy(false);
    }, 250);
  }

  async function create(size: string) {
    if (busy) return;
    setTeamSize(size);
    setBusy(true);
    setError("");
    const { ok, data } = await postCompany({ action: "create", name: name.trim(), industry, teamSize: size });
    setBusy(false);
    if (ok) {
      // Der Entstehungs-Moment: Iris-Punkte fusionieren zum Projekt.
      setFusing(true);
      window.dispatchEvent(new Event("schifta:company-changed"));
      setTimeout(() => setDone(true), 2050);
    } else {
      setError(data.error || "Hat nicht geklappt — bitte nochmal versuchen.");
    }
  }

  async function join() {
    if (busy) return;
    setBusy(true);
    setError("");
    const { ok } = await postCompany({ action: "join", code: code.trim() });
    setBusy(false);
    if (ok) {
      setDone(true);
      window.dispatchEvent(new Event("schifta:company-changed"));
    } else {
      setError("Dieser Code gehört zu keiner Firma.");
    }
  }

  const bigBtn =
    "flex w-full items-center gap-3.5 rounded-2xl bg-fill px-5 py-4 text-left text-[17px] font-semibold tracking-[-0.01em] transition hover:bg-line/60 active:scale-[0.99] disabled:opacity-60";
  const primaryBtn =
    "w-full rounded-full bg-ink px-5 py-3 text-base font-semibold text-paper transition hover:opacity-90 disabled:opacity-50";

  return (
    <Sheet open={open} onClose={close} label={mode === "create" ? "Firma anlegen" : "Einladung nutzen"} onBack={mode === "create" && step > 0 && !done && !fusing ? () => setStep(step - 1) : undefined}>
      {fusing && !done ? (
        <WordLoader geduld size={30} className="py-20" text={`${name.trim() || "Deine Firma"} wird angelegt`} />
      ) : done ? (
        <div className="py-6 text-center">
          <SuccessSeal size={64} />
          <p className="mt-5 text-[20px] font-bold tracking-tight text-ink">{mode === "create" ? "Firma angelegt" : "Beigetreten"}</p>
          <p className="mt-1 text-[15px] font-medium text-soft">{mode === "create" ? "Deine Firma ist angelegt und steht jetzt im Dashboard." : "Du bist der Firma beigetreten."}</p>
          <button onClick={close} className={`${primaryBtn} mt-6`}>
            Los geht&apos;s
          </button>
        </div>
      ) : mode === "join" ? (
        <div>
          <h3 className="text-title font-bold tracking-[-0.02em]">Einladung nutzen</h3>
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
            {busy ? "Einen Moment …" : "Beitreten"}
          </button>
          <button onClick={close} className="mt-3 w-full py-2 text-sm font-medium text-faint">
            Abbrechen
          </button>
        </div>
      ) : !isLead ? (
        <div>
          <h3 className="text-title font-bold tracking-[-0.02em]">Firma anlegen</h3>
          <p className="mt-2 text-[15px] leading-[1.5] text-soft">
            Firmen legt ein Admin an. Bist du Mitarbeiter, nutze deine Einladung.
          </p>
          <button onClick={close} className="mt-5 w-full py-2 text-sm font-medium text-faint">
            Abbrechen
          </button>
        </div>
      ) : (
        <div>
          {/* Tabs statt „Schritt x von 3" (Stefan, 23:25 Uhr): jeder
              Schritt mit 3D-Icon + Text; erledigte Schritte sind per
              Tipp wieder erreichbar. */}
          <div className="flex gap-1.5 rounded-full bg-fill p-1" role="tablist" aria-label="Einrichtung">
            {STEPS.map((s, i) => {
              const active = step === i;
              const reachable = i < step || (i === 1 && Boolean(name.trim())) || (i === 2 && Boolean(industry));
              return (
                <button
                  key={s.label}
                  role="tab"
                  aria-selected={active}
                  disabled={!reachable && !active}
                  onClick={() => reachable && setStep(i)}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-[14px] font-bold tracking-[-0.01em] transition ${
                    // Aktiver Tab UNMISSVERSTÄNDLICH (Stefan, 23:50 Uhr):
                    // gefülltes Primär-Blau mit weisser Schrift statt
                    // weiss-auf-hellgrau, das kaum zu erkennen war.
                    active ? "sel-on" : reachable ? "text-soft hover:text-ink" : "text-faint"
                  }`}
                >
                  <img src={s.icon} alt="" aria-hidden className="h-5 w-5 object-contain" />
                  {s.label}
                  {i < step && <span aria-hidden className={active ? "text-white" : "text-primary"}>✓</span>}
                </button>
              );
            })}
          </div>

          {step === 0 && (
            <>
              <div className="mt-6 flex items-center gap-3.5">
                <img src={STEPS[0].icon} alt="" aria-hidden className="h-11 w-11 shrink-0 object-contain" />
                <h3 className="text-title font-bold tracking-[-0.02em]">Wie heißt deine Firma?</h3>
              </div>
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
              <div className="mt-6 flex items-center gap-3.5">
                <img src={STEPS[1].icon} alt="" aria-hidden className="h-11 w-11 shrink-0 object-contain" />
                <h3 className="text-title font-bold tracking-[-0.02em]">Welche Branche?</h3>
              </div>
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
              <div className="mt-6 flex items-center gap-3.5">
                <img src={STEPS[2].icon} alt="" aria-hidden className="h-11 w-11 shrink-0 object-contain" />
                <h3 className="text-title font-bold tracking-[-0.02em]">Wie groß ist dein Team?</h3>
              </div>
              <div className="mt-5 flex flex-col gap-2">
                {TEAM_SIZES.map((t) => (
                  <button
                    key={t}
                    className={bigBtn}
                    disabled={busy}
                    onClick={() => void create(t)}
                  >
                    <span className="flex-1">{t}</span>
                    {busy && teamSize === t && <span className="text-[14px] font-semibold text-primary">Wird angelegt …</span>}
                  </button>
                ))}
              </div>
              {error && (
                <div className="mt-3">
                  <p className="text-sm text-danger">{error}</p>
                  <button onClick={() => teamSize && void create(teamSize)} disabled={busy} className="mt-2 text-sm font-bold text-primary">
                    Nochmal versuchen
                  </button>
                </div>
              )}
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
