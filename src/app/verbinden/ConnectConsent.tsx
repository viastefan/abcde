"use client";

import { useEffect, useState } from "react";
import BrandLogo, { type BrandId } from "@/components/BrandLogo";
import Iris from "@/components/Iris";

const LOGO: Record<string, BrandId> = { Claude: "claude", ChatGPT: "openai", Gemini: "gemini" };

/** Nicht angemeldet: Ziel merken (die Middleware führt nach dem Login zurück), dann zur Anmeldung. */
export function GoLogin() {
  useEffect(() => {
    document.cookie = `schifta_next=${encodeURIComponent(location.pathname + location.search)}; path=/; max-age=900; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    location.replace("/login");
  }, []);
  return <main className="vb"><Iris size={96} /></main>;
}

export default function ConnectConsent(p: { problem?: string; params?: Record<string, string>; name?: string; known?: string | null; target?: string; company?: string; person?: string }) {
  const [busy, setBusy] = useState<"ja" | "nein" | null>(null);
  const [error, setError] = useState("");

  async function answer(allow: boolean) {
    setBusy(allow ? "ja" : "nein");
    setError("");
    const res = await fetch("/api/oauth/authorize", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ params: p.params, allow }) }).catch(() => null);
    const j = await res?.json().catch(() => null);
    if (res?.ok && j?.redirect) { location.href = j.redirect; return; }
    setBusy(null);
    setError(j?.error || "Das ging gerade nicht. Versuch es noch einmal.");
  }

  if (p.problem) {
    return (
      <main className="vb"><div className="vb-box">
        <Iris size={84} />
        <h1>Das klappt so nicht.</h1>
        <p className="vb-sub">{p.problem}</p>
        <a className="vb-btn" href="/app">Zu Schifta</a>
      </div></main>
    );
  }
  return (
    <main className="vb"><div className="vb-box">
      <div className="vb-pair">
        {p.known && <BrandLogo id={LOGO[p.known]} size={60} label={p.known} className="text-ink" />}
        <Iris size={72} />
      </div>
      <h1>{p.known || "Fremde KI"} mit Schifta verbinden?</h1>
      <p className="vb-sub">{p.company}, angemeldet als {p.person}</p>
      <ul className="vb-list">
        <li>Liest Pläne, Aufgaben, Team und Zeiten, die auch du siehst.</li>
        <li>Plant Schichten, legt Objekte und Aufgaben an und schreibt Nachrichten in deinem Namen.</li>
        <li>Jede Aktion steht im Protokoll. Trennen kannst du jederzeit unter „KI verbinden“.</li>
      </ul>
      <p className={`vb-note ${p.known ? "" : "is-warn"}`}>
        {p.known ? `Die Daten gehen an ${p.target}.` : `Sie nennt sich „${p.name}“, wir kennen sie aber nicht. Die Daten gehen an ${p.target}. Erlaube das nur, wenn du die Verbindung gerade selbst gestartet hast.`}
      </p>
      {error && <p className="vb-err" role="alert">{error}</p>}
      <button type="button" className="vb-btn" disabled={Boolean(busy)} onClick={() => void answer(true)}>{busy === "ja" ? "Verbinde …" : "Erlauben"}</button>
      <button type="button" className="vb-btn is-quiet" disabled={Boolean(busy)} onClick={() => void answer(false)}>Nicht erlauben</button>
    </div></main>
  );
}
