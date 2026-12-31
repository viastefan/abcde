"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import BrandLogo, { type BrandId } from "@/components/BrandLogo";
import { SFlach } from "@/components/Logo";
import NelloSeide from "@/components/neu/NelloSeide";
import { Meldung } from "@/components/neu/NeuFelder";
import NeuRahmen from "@/components/neu/NeuRahmen";
import s from "@/components/neu/login.module.css";

const LOGO: Record<string, BrandId> = { Claude: "claude", ChatGPT: "openai", Gemini: "gemini" };
const NOCHMAL = "Das ging gerade nicht. Versuch es noch einmal.";
const senden = async (weg: string, body: object) => {
  const res = await fetch(weg, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  return { ok: Boolean(res?.ok), daten: (await res?.json().catch(() => null)) as { error?: string; redirect?: string } | null };
};

/** Zeichen der KI und unser S nebeneinander; ist die KI unbekannt, steht nur das S da. */
const Paar = ({ known }: { known?: string | null }) => <div className={s.paar} aria-hidden>{known && LOGO[known] && <i><BrandLogo id={LOGO[known]} size={26} label="" /></i>}<i><SFlach /></i></div>;
const Mitte = ({ children }: { children: ReactNode }) => <NeuRahmen>{children}</NeuRahmen>;

/** Nicht angemeldet: Ziel merken (die Middleware führt nach dem Login zurück), dann zur Anmeldung. */
export function GoLogin() {
  useEffect(() => {
    document.cookie = `schifta_next=${encodeURIComponent(location.pathname + location.search)}; path=/; max-age=900; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    location.replace("/login");
  }, []);
  return <main className={s.warten}><NelloSeide size={72} /></main>;
}

/** Angemeldet, aber noch ohne Firma: Firma direkt hier anlegen, danach geht es mit dem Erlauben weiter. */
export function NeueFirma({ known }: { known?: string | null }) {
  const [name, setName] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function anlegen(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) { setError("Bitte einen Firmennamen angeben."); return; }
    setBusy(true); setError("");
    const r = await senden("/api/company", { action: "create", name: name.trim() });
    if (r.ok) { location.reload(); return; }
    setBusy(false); setError(r.daten?.error || NOCHMAL);
  }
  return (
    <Mitte>
      <form className={s.form} onSubmit={(e) => void anlegen(e)} noValidate>
        <Paar known={known} />
        <h1>Leg zuerst deine Firma an. <span>Danach kann {known || "deine KI"} Team, Objekte und Schichtplan für dich einrichten.</span></h1>
        <label className={s.feld}><input value={name} onChange={(e) => { setName(e.target.value); setError(""); }} placeholder=" " maxLength={80} autoFocus autoComplete="organization" /><span>Name deiner Firma</span></label>
        <Meldung text={error} />
        <button type="submit" disabled={busy}>{busy ? "Lege an …" : "Firma anlegen und weiter"}</button>
      </form>
    </Mitte>
  );
}

/** Die Frage „Darf diese KI an deine Daten?". Aussehen seit 31.12.2026 wie die Anmeldung; was erlaubt wird und wohin die Daten gehen, steht unverändert da. */
export default function ConnectConsent(p: { problem?: string; params?: Record<string, string>; name?: string; known?: string | null; target?: string; company?: string; person?: string; kunde?: boolean }) {
  const [busy, setBusy] = useState<"ja" | "nein" | null>(null), [error, setError] = useState("");
  async function answer(allow: boolean) {
    setBusy(allow ? "ja" : "nein"); setError("");
    const r = await senden("/api/oauth/authorize", { params: p.params, allow });
    if (r.ok && r.daten?.redirect) { location.href = r.daten.redirect; return; }
    setBusy(null); setError(r.daten?.error || NOCHMAL);
  }
  if (p.problem) return (
    <Mitte>
      <div className={s.form}>
        <h1>Das klappt so nicht. <span>{p.problem}</span></h1>
        <a className={s.haupt} href="/app">Zu Stundello</a>
      </div>
    </Mitte>
  );
  return (
    <Mitte>
      <div className={s.form}>
        <Paar known={p.known} />
        <h1>{p.known || "Fremde KI"} mit Stundello verbinden? <span>{p.company}, angemeldet als {p.person}</span></h1>
        <ul className={s.punkte}>
          {p.kunde ? (
            <li>Liest deine Objekte, Termine, Kontrollen und Dokumente. Ändern kann sie nichts.</li>
          ) : (
            <>
              <li>Liest Pläne, Aufgaben, Team und Zeiten, die auch du siehst.</li>
              <li>Plant Schichten, legt Objekte und Aufgaben an, lädt Mitarbeiter ein und schreibt Nachrichten in deinem Namen.</li>
            </>
          )}
          <li>Jede Aktion steht im Protokoll. Trennen kannst du jederzeit unter „KI verbinden“.</li>
        </ul>
        <p className={s.ziel} data-warnt={p.known ? undefined : ""}>
          {p.known ? `Die Daten gehen an ${p.target}.` : `Sie nennt sich „${p.name}“, wir kennen sie aber nicht. Die Daten gehen an ${p.target}. Erlaube das nur, wenn du die Verbindung gerade selbst gestartet hast.`}
        </p>
        <Meldung text={error} />
        <button type="button" disabled={Boolean(busy)} onClick={() => void answer(true)}>{busy === "ja" ? "Verbinde …" : "Erlauben"}</button>
        <button type="button" className={s.still} disabled={Boolean(busy)} onClick={() => void answer(false)}>Nicht erlauben</button>
      </div>
    </Mitte>
  );
}
