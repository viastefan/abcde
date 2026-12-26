"use client";

/** Archiv ohne Anmeldung öffnen: Kontonummer und Code eintippen oder den QR der Profilkarte scannen (dann steht beides hinter der Raute). */
import { useCallback, useEffect, useRef, useState } from "react";
import s from "./archiv.module.css";

type Data = { number: string; name: string; company: string; months: { month: string; count: number; ms: number }[] };
const nr = (v: string) => v.replace(/\D/g, "").slice(0, 9).replace(/(\d{3})(?=\d)/g, "$1 ");
const cd = (v: string) => v.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 16).replace(/(.{4})(?=.)/g, "$1-");
const hours = (ms: number) => { const m = Math.round(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} Std.${m % 60 ? ` ${m % 60} Min.` : ""}` : `${m} Min.`; };
const name = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString("de-DE", { month: "long" });
const last = (m: string) => { const [y, k] = m.split("-").map(Number); return `${m}-${String(new Date(y, k, 0).getDate()).padStart(2, "0")}`; };

export default function ArchivOeffnen() {
  const [number, setNumber] = useState("");
  const [code, setCode] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const once = useRef(false);

  const call = useCallback(async (n: string, c: string, more: Record<string, string> = {}) => {
    const r = await fetch("/api/archiv/offen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ number: n, code: c, ...more }) }).catch(() => null);
    if (!r?.ok) throw new Error((await r?.json().catch(() => null))?.error || "Keine Verbindung. Bitte versuche es noch einmal.");
    return r;
  }, []);

  const open = useCallback(async (n: string, c: string) => {
    setBusy("open"); setErr("");
    try { setData(await (await call(n, c)).json()); } catch (e) { setErr((e as Error).message); }
    setBusy("");
  }, [call]);

  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const [n, c] = window.location.hash.slice(1).split(".");
    if (!n || !c) return;
    setNumber(nr(n)); setCode(cd(c));
    // Der Code soll nicht in der Adresszeile und im Verlauf stehen bleiben.
    window.history.replaceState(null, "", "/archiv");
    void open(n, c);
  }, [open]);

  async function load(id: string, more: Record<string, string>, file: string) {
    setBusy(id); setErr("");
    try {
      const url = URL.createObjectURL(await (await call(number, code, more)).blob());
      const a = document.createElement("a"); a.href = url; a.download = file; a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 20_000);
    } catch (e) { setErr((e as Error).message); }
    setBusy("");
  }

  const years = data ? [...new Set(data.months.map((m) => m.month.slice(0, 4)))] : [];
  return (
    <main className={s.page}>
      <a className={s.brand} href="/">Stundello</a>
      {!data ? (
        <form className={s.card} onSubmit={(e) => { e.preventDefault(); void open(number, code); }}>
          <h1>Archiv öffnen</h1>
          <p>Kontonummer und Abrufcode stehen auf deiner Karte in der App.</p>
          <label><span>Kontonummer</span><input inputMode="numeric" autoComplete="off" placeholder="000 000 000" value={number} onChange={(e) => setNumber(nr(e.target.value))} /></label>
          <label><span>Abrufcode</span><input autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX-XXXX-XXXX" value={code} onChange={(e) => setCode(cd(e.target.value))} /></label>
          {err && <p className={s.err} role="alert">{err}</p>}
          <button type="submit" disabled={busy !== "" || number.length < 11 || code.length < 19}>{busy ? "Wird geöffnet" : "Öffnen"}</button>
        </form>
      ) : (
        <section className={s.open}>
          <header>
            <h1>{data.name || "Archiv"}</h1>
            <p>{[data.company, `Konto ${data.number}`].filter(Boolean).join(", ")}</p>
          </header>
          <div className={s.quick}>
            <button type="button" disabled={busy !== ""} onClick={() => void load("all", { kind: "all" }, "stundello-alles.pdf")}><b>{busy === "all" ? "Wird erstellt" : "Alles in einer PDF"}</b><span>Profil, Zeiten, Abwesenheiten, Löhne</span></button>
            <button type="button" disabled={busy !== ""} onClick={() => void load("protocol", { kind: "protocol" }, "stundello-protokoll.pdf")}><b>{busy === "protocol" ? "Wird erstellt" : "Protokoll"}</b><span>Mit Prüfsummen</span></button>
          </div>
          {err && <p className={s.err} role="alert">{err}</p>}
          {years.map((y) => (
            <div key={y} className={s.year}>
              <h2>{y}</h2>
              <ul>
                {data.months.filter((m) => m.month.startsWith(y)).map((m) => (
                  <li key={m.month}>
                    <button type="button" disabled={busy !== ""} onClick={() => void load(m.month, { kind: "times", from: `${m.month}-01`, to: last(m.month) }, `stundenzettel-${m.month}.pdf`)}>
                      <span><b>{name(m.month)}</b><i>{m.count === 1 ? "1 Schicht" : `${m.count} Schichten`}, {hours(m.ms)}</i></span>
                      <em>{busy === m.month ? "Lädt" : "PDF"}</em>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {!data.months.length && <p className={s.none}>Noch keine beendeten Schichten.</p>}
          <p className={s.none}>Jede PDF wird beim Laden frisch erstellt und zeigt den heutigen Stand.</p>
        </section>
      )}
    </main>
  );
}
