"use client";
import { useState } from "react";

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

  const card = { background: "#fff", borderRadius: 24, padding: 22 } as const;
  const field = { width: "100%", height: 50, borderRadius: 14, border: 0, background: "#f1eee8", padding: "0 16px", fontSize: 17, fontWeight: 600, color: "#0a132a", boxSizing: "border-box" } as const;
  const ready = code.replace(/[^0-9a-zA-Z]/g, "").length === 12;
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={{ ...card, display: "grid", gap: 12 }}>
        <label htmlFor="pn" style={{ fontSize: 14, fontWeight: 600, color: "#56607d" }}>Nummer von der PDF</label>
        <input id="pn" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABCD-EFGH-JKLM" autoComplete="off" spellCheck={false} style={field} />
        <label htmlFor="pf" style={{ fontSize: 14, fontWeight: 600, color: "#56607d" }}>Datei dazu (freiwillig, bleibt auf deinem Gerät)</label>
        <input id="pf" type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} style={{ fontSize: 15 }} />
        <button type="button" onClick={check} disabled={!ready || busy}
          style={{ height: 46, borderRadius: 999, border: 0, background: ready ? "#5d7a98" : "#e7e3db", color: ready ? "#fff" : "#56607d", fontSize: 16, fontWeight: 700, cursor: ready ? "pointer" : "default" }}>
          {busy ? "Prüfe …" : "Prüfen"}
        </button>
      </div>
      {res && (
        <div role="status" style={{ ...card, background: res.error || !res.found || res.fileMatches === false ? "rgba(201,54,54,.10)" : "#fff" }}>
          {res.error ? (
            <p style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{res.error}</p>
          ) : !res.found ? (
            <p style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Diese Nummer kennt Stundello nicht. Bitte prüfe die Eingabe.</p>
          ) : (
            <div style={{ display: "grid", gap: 6 }}>
              <p style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
                {res.fileMatches === false ? "Die Nummer ist echt, die Datei wurde aber verändert." : res.fileMatches ? "Echt und unverändert." : "Die Nummer stammt aus Stundello."}
              </p>
              <p style={{ margin: 0, fontSize: 15, color: "#56607d" }}>
                Nr. {res.code} · erzeugt am {res.at ? new Date(res.at).toLocaleString("de-DE", { dateStyle: "long", timeStyle: "short" }) : ""} · {res.pages} {res.pages === 1 ? "Seite" : "Seiten"}
              </p>
              {!res.fileChecked && <p style={{ margin: 0, fontSize: 14, color: "#56607d" }}>Wähle die Datei dazu aus, dann siehst du auch, ob sie unverändert ist.</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
