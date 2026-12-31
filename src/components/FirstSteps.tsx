"use client";

import { useHomeCard } from "@/lib/homeCards";

/**
 * Erste Schritte (13.12.2026) — auf der Home des Admins, solange die
 * Firma noch leer ist: erstes Objekt, erster Mitarbeiter, Daten
 * übernehmen. Jeder Schritt ist ein Satz und eine Aktion; erledigt
 * wird er aus echten Daten (Objekte, Mitglieder, Übernahmen), nicht
 * aus einem Klick. Sind alle drei erledigt, verschwindet die Karte.
 * Dieselben Server-Routen wie überall (/api/sites, /api/admin/members,
 * /api/admin/import) — keine neue Berechtigung.
 */
import { useEffect, useState } from "react";
import AddressSearch from "./AddressSearch";

type Props = { sites: number; workers: number };

const primary =
  "inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-ink px-4 text-[14.5px] font-semibold text-paper transition active:scale-[0.98] disabled:opacity-40";
const quiet = primary.replace("bg-ink", "bg-fill").replace("text-paper", "text-ink");
const input =
  "h-11 w-full rounded-2xl bg-fill px-4 text-[15.5px] outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/50";

async function post(url: string, body: unknown): Promise<string | null> {
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) return null;
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    return d.error || "Das hat nicht geklappt — bitte noch einmal.";
  } catch {
    return "Keine Verbindung — bitte gleich noch einmal.";
  }
}

export default function FirstSteps({ sites, workers }: Props) {
  const [cardOn, setCardOn] = useHomeCard("firstSteps");
  const [imports, setImports] = useState<number | null>(null);
  const [openStep, setOpenStep] = useState<"site" | "person" | null>(null);
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      const res = await fetch("/api/admin/import", { cache: "no-store" }).catch(() => null);
      if (res?.ok) {
        const d = (await res.json()) as { batches?: { undoneAt?: string }[] };
        setImports((d.batches || []).filter((x) => !x.undoneAt).length);
      } else setImports(0);
    };
    void load();
    window.addEventListener("schifta:company-changed", load);
    return () => window.removeEventListener("schifta:company-changed", load);
  }, []);

  if (imports === null) return null;
  const steps = [
    { key: "site" as const, icon: "/icons3d/home.png", title: "Erstes Objekt", done: sites > 0 },
    { key: "person" as const, icon: "/icons3d/team.png", title: "Ersten Mitarbeiter einladen", done: workers > 0 },
    { key: "import" as const, icon: "/icons3d/dokumente.png", title: "Daten übernehmen", done: imports > 0 },
  ];
  if (steps.every((s) => s.done)) return null;
  // Nur der nächste Schritt ist blau, die anderen bleiben ruhig.
  const next = steps.find((s) => !s.done);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    const err =
      openStep === "site"
        ? await post("/api/sites", { name: a.trim(), address: b.trim() || undefined })
        : await post("/api/admin/members", { name: a.trim(), email: b.trim() });
    setBusy(false);
    if (err) {
      setError(err);
      return;
    }
    setOpenStep(null);
    setA("");
    setB("");
    window.dispatchEvent(new Event("schifta:company-changed"));
  }

  if (!cardOn) return null;
  return (
    <section className="fst mt-6 rounded-card bg-white p-5 card-soft" aria-label="Erste Schritte">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-section font-bold tracking-tight">Erste Schritte</h3>
        <button type="button" onClick={() => setCardOn(false)} aria-label="Erste Schritte ausblenden" title="Ausblenden (in den Einstellungen wieder an)" className="home-x">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      <ul className="mt-3 flex flex-col gap-1">
        {steps.map((s) => (
          <li key={s.key}>
            <div className="flex min-h-14 items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.icon} alt="" aria-hidden className={`h-9 w-9 shrink-0 object-contain ${s.done ? "opacity-50" : ""}`} />
              <span className={`min-w-0 flex-1 text-[16px] font-semibold ${s.done ? "text-ink/55 line-through decoration-2" : ""}`}>{s.title}</span>
              {s.done ? (
                <span aria-label="Erledigt" className="grid h-8 w-8 place-items-center text-live">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </span>
              ) : s.key === "import" ? (
                <button className={s === next ? primary : quiet} onClick={() => window.dispatchEvent(new CustomEvent("schifta:open-import"))}>
                  Starten
                </button>
              ) : openStep === s.key ? null : (
                <button
                  className={s === next ? primary : quiet}
                  onClick={() => {
                    setOpenStep(s.key as "site" | "person");
                    setA("");
                    setB("");
                    setError("");
                  }}
                >
                  {s.key === "site" ? "Anlegen" : "Einladen"}
                </button>
              )}
            </div>
            {openStep === s.key && !s.done && (
              <form
                className="animate-rise flex flex-col gap-2 pb-3 pt-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit();
                }}
              >
                <input className={input} value={a} onChange={(e) => setA(e.target.value)} placeholder={s.key === "site" ? "Name, z. B. Praxis Dr. Sommer" : "Name"} aria-label="Name" autoFocus />
                {s.key === "site" ? (
                  <AddressSearch value={b} onChange={setB} wrapCls="relative" className={input} placeholder="Adresse (optional)" ariaLabel="Adresse" autoComplete="street-address" showPlaces={false} onPickAddress={(x) => setB(x.label)} />
                ) : (
                  <input className={input} value={b} onChange={(e) => setB(e.target.value)} placeholder="E-Mail" aria-label="E-Mail" type="email" />
                )}
                {error && <p role="alert" className="text-[15px] font-semibold text-danger">{error}</p>}
                <div className="flex justify-end gap-2">
                  <button type="button" className="h-10 rounded-full bg-fill px-4 text-[14.5px] font-semibold" onClick={() => setOpenStep(null)}>
                    Abbrechen
                  </button>
                  <button className={primary} disabled={busy || !a.trim() || (s.key === "person" && !b.trim())}>
                    {busy ? "Einen Moment …" : s.key === "site" ? "Objekt anlegen" : "Einladung senden"}
                  </button>
                </div>
              </form>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
