"use client";

import { useState } from "react";
import s from "./seite.module.css";

/** Adresse des Konnektors zum Kopieren, darunter die Konfiguration für Programme, die sich nicht selbst anmelden (Muse; Cursor kann es, siehe lib/mcp/oauth.ts). */
export default function Adresse({ url, code }: { url: string; code: string }) {
  const [da, setDa] = useState("");
  const kopiere = async (was: string, text: string) => { try { await navigator.clipboard.writeText(text); setDa(was); setTimeout(() => setDa(""), 1800); } catch { /* ohne Zwischenablage bleibt der Text markierbar */ } };
  return (
    <div className={s.adresse}>
      <div><span>Deine Adresse</span><code>{url}</code><button type="button" className={s.start} onClick={() => kopiere("url", url)}>{da === "url" ? "Kopiert" : "Kopieren"}</button></div>
      <details>
        <summary>Konfiguration für Programme ohne Anmeldung<i aria-hidden /></summary>
        <div><p>Zum Beispiel Muse: Token in der App unter „KI verbinden“ erzeugen und hier einsetzen.</p><pre>{code}</pre><button type="button" className={s.zweite} onClick={() => kopiere("code", code)}>{da === "code" ? "Kopiert" : "Konfiguration kopieren"}</button></div>
      </details>
    </div>
  );
}
