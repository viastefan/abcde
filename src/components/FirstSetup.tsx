"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { IrisLoop } from "./IrisMoments";

/**
 * Erster Einstieg nach dem Login (Stefan, 13.12.2026): Wer noch keiner
 * Firma angehört, wird gefragt „Unternehmen oder Mitarbeiter?".
 *  - Unternehmen: Firmenname → Branche → ERSTES OBJEKT → Dashboard
 *    (das Objekt steht danach als Karte auf der Home des Admins).
 *  - Mitarbeiter: Einladungs-Code → Beitritt.
 * Danach (13.12.2026): „Womit fängst du an?" — erstes Objekt, erster
 * Mitarbeiter oder Daten übernehmen; was offen bleibt, steht auf der
 * Home als „Erste Schritte".
 * „Später" legt den Einstieg nur für diese Sitzung beiseite; die
 * „Los geht's"-Karte auf der Home bleibt als zweiter Weg bestehen.
 * Alle Aufrufe laufen über dieselben Server-Routen wie bisher
 * (/api/company create|join, /api/sites) — keine neue Berechtigung.
 */
const INDUSTRIES = ["Reinigung", "Handwerk", "Pflege", "Gastro", "Büro", "Sonstiges"];

async function call(url: string, body: unknown): Promise<{ ok: boolean; error?: string }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 25_000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: res.ok, error: d.error };
  } catch {
    return { ok: false, error: "Keine Verbindung — bitte kurz warten und noch einmal versuchen." };
  } finally {
    clearTimeout(t);
  }
}

type Step = "choose" | "name" | "industry" | "start" | "site" | "person" | "code" | "done";

export default function FirstSetup({ userName, onDone }: { userName: string; onDone: () => void }) {
  const [step, setStep] = useState<Step>("choose");
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [siteName, setSiteName] = useState("");
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [personName, setPersonName] = useState("");
  const [personEmail, setPersonEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(false);

  const first = userName.trim().split(/\s+/)[0] || "";
  const input =
    "w-full rounded-2xl bg-fill px-4 py-3.5 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/60";
  // Haupttaste nach den Gestaltungs-Regeln: hell schwarz, dunkel hell, h-11.
  const primary =
    "h-11 w-full rounded-full bg-ink px-5 text-[15.5px] font-semibold text-paper transition active:scale-[0.99] disabled:opacity-40";
  const card =
    "flex w-full flex-col gap-1 rounded-card bg-fill px-5 py-5 text-left transition hover:bg-line/60 active:scale-[0.99]";

  // Abschluss: die Iris schreibt ein Erfolgswort, dann geht es ins Dashboard.
  useEffect(() => {
    if (step !== "done") return;
    window.dispatchEvent(new Event("schifta:company-changed"));
    const t = window.setTimeout(() => onDone(), 2900);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  function finish() {
    window.dispatchEvent(new Event("schifta:company-changed"));
    onDone();
  }
  function later() {
    try {
      sessionStorage.setItem("schifta:onboarding-later", "1");
    } catch {
      /* ignorieren */
    }
    onDone();
  }
  function back() {
    setError("");
    setStep(
      step === "industry" ? "name" : step === "code" || step === "name" ? "choose" : step === "site" || step === "person" ? "start" : step,
    );
  }

  async function createCompany() {
    if (busy) return;
    setBusy(true);
    setError("");
    // Firma nur einmal anlegen — bei „Objekt später nachtragen" nicht doppelt.
    if (!created) {
      const r = await call("/api/company", { action: "create", name: name.trim(), industry });
      if (!r.ok) {
        setBusy(false);
        setError(r.error || "Das hat nicht geklappt — bitte noch einmal versuchen.");
        return;
      }
      setCreated(true);
      window.dispatchEvent(new Event("schifta:company-changed"));
    }
    setBusy(false);
    setStep("start");
  }

  async function addPerson() {
    if (busy || !personName.trim() || !personEmail.trim()) return;
    setBusy(true);
    setError("");
    const r = await call("/api/admin/members", { name: personName.trim(), email: personEmail.trim() });
    setBusy(false);
    if (!r.ok) {
      setError(r.error || "Die Einladung hat nicht geklappt — bitte noch einmal versuchen.");
      return;
    }
    setStep("done");
  }

  /** Daten übernehmen: Einstieg schließen, Assistent über die Home öffnen. */
  function openImport() {
    try {
      sessionStorage.setItem("schifta:open-import", "1");
    } catch {
      /* ignorieren */
    }
    finish();
    window.setTimeout(() => window.dispatchEvent(new CustomEvent("schifta:open-import")), 120);
  }

  async function addSite() {
    if (busy || !siteName.trim()) return;
    setBusy(true);
    setError("");
    const r = await call("/api/sites", { name: siteName.trim(), address: address.trim() || undefined });
    setBusy(false);
    if (!r.ok) {
      setError(r.error || "Das Objekt ließ sich nicht anlegen — bitte noch einmal versuchen.");
      return;
    }
    setStep("done");
  }

  async function join() {
    if (busy || !code.trim()) return;
    setBusy(true);
    setError("");
    const r = await call("/api/company", { action: "join", code: code.trim() });
    setBusy(false);
    if (!r.ok) {
      setError("Dieser Code gehört zu keiner Firma — bitte prüfe ihn bei deinem Admin.");
      return;
    }
    setStep("done");
  }

  return createPortal(
    <div className="fixed inset-0 z-[95] overflow-y-auto bg-paper" role="dialog" aria-modal="true" aria-label="Willkommen bei Schifta">
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pb-10 pt-8">
        {/* Kein Logo im Kopf (Regel 13.12.2026: keine Zusätze); nur
            „Später" rechts, und im Abschluss gar nichts. */}
        {step !== "done" && (
          <div className="flex items-center justify-between">
            {step !== "choose" && step !== "start" ? (
              <button
                onClick={back}
                aria-label="Einen Schritt zurück"
                className="grid h-10 w-10 place-items-center rounded-full bg-fill text-ink transition active:scale-95"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </button>
            ) : (
              <span />
            )}
            <button onClick={step === "start" ? finish : later} className="min-h-11 px-2 text-[15px] font-semibold text-ink/70 transition hover:text-ink">
              Später
            </button>
          </div>
        )}

        <div className="flex flex-1 flex-col justify-center py-10">
          {step === "choose" && (
            <div className="animate-rise">
              <h1 className="text-[30px] font-bold leading-[1.1] tracking-[-0.03em]">
                {first ? `Willkommen, ${first}.` : "Willkommen."}
              </h1>
              <p className="mt-2 text-[16px] font-medium text-ink/80">Wie nutzt du Schifta?</p>
              <div className="mt-8 flex flex-col gap-3">
                <button className={card} onClick={() => setStep("name")}>
                  <span className="text-[18px] font-bold tracking-[-0.01em]">Unternehmen</span>
                  <span className="text-[15px] font-medium text-ink/75">Ich leite einen Betrieb und plane mein Team.</span>
                </button>
                <button className={card} onClick={() => setStep("code")}>
                  <span className="text-[18px] font-bold tracking-[-0.01em]">Mitarbeiter</span>
                  <span className="text-[15px] font-medium text-ink/75">Ich habe einen Einladungs-Code von meinem Admin.</span>
                </button>
              </div>
            </div>
          )}

          {step === "name" && (
            <form
              className="animate-rise"
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim()) setStep("industry");
              }}
            >
              <h1 className="text-[28px] font-bold leading-[1.1] tracking-[-0.03em]">Wie heißt dein Unternehmen?</h1>
              <input
                className={`${input} mt-7`}
                placeholder="Firmenname"
                aria-label="Firmenname"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
              <button type="submit" disabled={!name.trim()} className={`${primary} mt-5`}>
                Weiter
              </button>
            </form>
          )}

          {step === "industry" && (
            <div className="animate-rise">
              <h1 className="text-[28px] font-bold leading-[1.1] tracking-[-0.03em]">Welche Branche?</h1>
              <div className="mt-7 flex flex-wrap gap-2.5">
                {INDUSTRIES.map((i) => (
                  <button
                    key={i}
                    onClick={() => setIndustry(i)}
                    aria-pressed={industry === i}
                    className={`rounded-full px-5 py-3 text-[15.5px] font-semibold transition ${
                      industry === i ? "bg-ink text-paper" : "bg-fill text-ink hover:bg-line/60"
                    }`}
                  >
                    {i}
                  </button>
                ))}
              </div>
              {error && <p role="alert" className="mt-4 text-[15px] font-semibold text-danger">{error}</p>}
              <button onClick={() => void createCompany()} disabled={!industry || busy} className={`${primary} mt-8`}>
                {busy ? "Wird angelegt …" : "Weiter"}
              </button>
            </div>
          )}

          {step === "start" && (
            <div className="animate-rise">
              <h1 className="text-[28px] font-bold leading-[1.1] tracking-[-0.03em]">Womit fängst du an?</h1>
              <div className="mt-7 flex flex-col gap-3">
                {(
                  [
                    ["/icons3d/home.png", "Erstes Objekt", () => setStep("site")],
                    ["/icons3d/team.png", "Ersten Mitarbeiter einladen", () => setStep("person")],
                    ["/icons3d/dokumente.png", "Daten übernehmen", openImport],
                  ] as const
                ).map(([icon, label, go]) => (
                  <button key={label} className={`${card} flex-row items-center gap-4`} onClick={go}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={icon} alt="" aria-hidden className="h-10 w-10 shrink-0 object-contain" />
                    <span className="text-[17px] font-bold tracking-[-0.01em]">{label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === "person" && (
            <form
              className="animate-rise"
              onSubmit={(e) => {
                e.preventDefault();
                void addPerson();
              }}
            >
              <h1 className="text-[28px] font-bold leading-[1.1] tracking-[-0.03em]">Wer arbeitet mit?</h1>
              <p className="mt-2 text-[15.5px] font-medium text-ink/80">Die Einladung kommt per E-Mail. Angemeldet wird mit einem Code.</p>
              <input
                className={`${input} mt-7`}
                placeholder="Name"
                aria-label="Name"
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                autoComplete="off"
                autoFocus
              />
              <input
                className={`${input} mt-3`}
                placeholder="E-Mail"
                aria-label="E-Mail"
                type="email"
                inputMode="email"
                value={personEmail}
                onChange={(e) => setPersonEmail(e.target.value)}
                autoComplete="off"
              />
              {error && <p role="alert" className="mt-4 text-[15px] font-semibold text-danger">{error}</p>}
              <button type="submit" disabled={!personName.trim() || !personEmail.trim() || busy} className={`${primary} mt-5`}>
                {busy ? "Einen Moment …" : "Einladen"}
              </button>
            </form>
          )}

          {step === "site" && (
            <form
              className="animate-rise"
              onSubmit={(e) => {
                e.preventDefault();
                void addSite();
              }}
            >
              <h1 className="text-[28px] font-bold leading-[1.1] tracking-[-0.03em]">Dein erstes Objekt</h1>
              <p className="mt-2 text-[15.5px] font-medium text-ink/80">
                Wo arbeitet dein Team? Das Objekt erscheint danach auf deinem Dashboard.
              </p>
              <input
                className={`${input} mt-7`}
                placeholder="Name, z. B. Praxis Dr. Sommer"
                aria-label="Objektname"
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                autoFocus
              />
              <input
                className={`${input} mt-3`}
                placeholder="Adresse (optional)"
                aria-label="Adresse"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                autoComplete="street-address"
              />
              {error && <p role="alert" className="mt-4 text-[15px] font-semibold text-danger">{error}</p>}
              <button type="submit" disabled={!siteName.trim() || busy} className={`${primary} mt-5`}>
                {busy ? "Einen Moment …" : "Objekt hinzufügen"}
              </button>
            </form>
          )}

          {step === "done" && (
            <IrisLoop size={72} />
          )}

          {step === "code" && (
            <form
              className="animate-rise"
              onSubmit={(e) => {
                e.preventDefault();
                void join();
              }}
            >
              <h1 className="text-[28px] font-bold leading-[1.1] tracking-[-0.03em]">Dein Einladungs-Code</h1>
              <p className="mt-2 text-[15.5px] font-medium text-ink/80">Den Code bekommst du von deinem Admin.</p>
              <input
                className={`${input} mt-7 uppercase placeholder:normal-case`}
                placeholder="Code, z. B. K7P2QX"
                aria-label="Einladungs-Code"
                autoCapitalize="characters"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                autoFocus
              />
              {error && <p role="alert" className="mt-3 text-[15px] font-semibold text-danger">{error}</p>}
              <button type="submit" disabled={!code.trim() || busy} className={`${primary} mt-5`}>
                {busy ? "Einen Moment …" : "Beitreten"}
              </button>
            </form>
          )}
        </div>

      </div>
    </div>
  , document.body);
}
