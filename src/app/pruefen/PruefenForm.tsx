"use client";
import { useState } from "react";
import NelloSeide from "@/components/neu/NelloSeide";
import s from "./pruefen.module.css";

type Res = { found: boolean; code?: string; at?: string; pages?: number; fileChecked?: boolean; fileMatches?: boolean | null; error?: string };

async function sha256Hex(file: File): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export default function PruefenForm() {
  const [code, setCode] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Res | null>(null);

  async function check() {
    setBusy(true);
    setRes(null);
    try {
      const sha256 = file ? await sha256Hex(file) : undefined;
      const r = await fetch("/api/pruefen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, sha256 }) });
      setRes((await r.json()) as Res);
    } catch {
      setRes({ found: false, error: "Das hat gerade nicht geklappt. Bitte noch einmal versuchen." });
    }
    setBusy(false);
  }

  const nummer = code.replace(/[^0-9a-zA-Z]/g, ""), ready = nummer.length === 12;
  const schlecht = Boolean(res && (res.error || !res.found || res.fileMatches === false));
  return (
    <form className={s.form} onSubmit={(e) => { e.preventDefault(); if (ready && !busy) void check(); }} noValidate>
      <label className={s.feld}>
        <input value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setRes(null); }} placeholder=" " autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="go" maxLength={20} />
        <span>Nummer von der PDF</span>
        {busy && <i aria-hidden><NelloSeide size={26} /></i>}
      </label>
      <label className={s.datei} data-da={file ? "" : undefined}>
        <input type="file" accept="application/pdf" onChange={(e) => { setFile(e.target.files?.[0] || null); setRes(null); }} />
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M14 3.5H7.5A2 2 0 0 0 5.5 5.5v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z" /><path d="M14 3.5V8h4.5" /></svg>
        <span>{file ? file.name : "Datei dazu wählen"}<small>{file ? "Tippen, um eine andere zu wählen" : "Freiwillig, bleibt auf deinem Gerät"}</small></span>
      </label>
      <button type="submit" disabled={!ready || busy}>{busy ? "Prüfe …" : "Prüfen"}</button>
      <div className={s.antwort} role="status" data-an={res ? "" : undefined} data-schlecht={schlecht || undefined}>
        {res && (
          <div>
            <b>{res.error ? res.error : !res.found ? "Diese Nummer kennt Stundello nicht." : res.fileMatches === false ? "Die Nummer ist echt, die Datei wurde aber verändert." : res.fileMatches ? "Echt und unverändert." : "Die Nummer stammt aus Stundello."}</b>
            {!res.error && !res.found && <p>Bitte prüfe die Eingabe.</p>}
            {!res.error && res.found && <p>Nr. {res.code}, erzeugt am {res.at ? new Date(res.at).toLocaleString("de-DE", { dateStyle: "long", timeStyle: "short" }) : ""}, {res.pages} {res.pages === 1 ? "Seite" : "Seiten"}</p>}
            {!res.error && res.found && !res.fileChecked && <p>Wähle die Datei dazu aus, dann siehst du auch, ob sie unverändert ist.</p>}
          </div>
        )}
      </div>
    </form>
  );
}
