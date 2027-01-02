"use client";

import { useState } from "react";
import BrandLogo, { BRAND_NAME, type BrandId } from "@/components/BrandLogo";
import g from "./seite.module.css";
import s from "./kieinrichten.module.css";

/**
 * Einrichten in drei Schritten, je KI genau der Weg, der dort gilt (Stefan, 02.01.2027: „die Logos klicken können, zum Beispiel Claude oder ChatGPT"). Die Wege stehen auch in der App: components/ConnectorsView.tsx, KIS.
 * Alle vier Fassungen stehen im Dokument, gezeigt wird die gewählte.
 */
type Ki = { id: BrandId; ton: string; link?: string; hinweis?: string; schritte: [h: string, p: string][] };
const ADRESSE: [string, string] = ["Adresse kopieren", "Sie steht hier unten und in der App unter „KI verbinden“."], JA: [string, string] = ["Anmelden und erlauben", "Stundello öffnet sich, du meldest dich an und klickst auf Erlauben. Fertig."];
const KIS: Ki[] = [
  { id: "claude", ton: "#d97757", link: "https://claude.ai/settings/connectors", schritte: [ADRESSE, ["In Claude eintragen", "Einstellungen, Connectors, eigenen Connector hinzufügen."], JA] },
  { id: "openai", ton: "#141414", link: "https://chatgpt.com/#settings/Connectors", hinweis: "Geht im Browser und je nach ChatGPT-Tarif.", schritte: [ADRESSE, ["In ChatGPT eintragen", "Einstellungen, Apps & Connectors, dort im Entwicklermodus eine eigene App anlegen."], JA] },
  { id: "gemini", ton: "#7d6bd6", link: "https://gemini.google.com/", hinweis: "Google schaltet eigene Apps nach und nach frei, offiziell bisher nur in den USA.", schritte: [ADRESSE, ["In Gemini eintragen", "Am Computer: Settings, Connected Apps, Custom apps."], JA] },
  { id: "meta", ton: "#0866ff", hinweis: "Muse meldet sich nicht selbst an, darum braucht es ein Token.", schritte: [["Token erzeugen", "In der App unter „KI verbinden“."], ["In Muse eintragen", "Settings, MCP, Server hinzufügen."], ["Adresse und Token einsetzen", "Die fertige Konfiguration steht hier unten. Fertig."]] },
];

export default function KiEinrichten({ url, code }: { url: string; code: string }) {
  const [n, setN] = useState(0), [da, setDa] = useState(""), token = KIS[n].id === "meta";
  const kopiere = async (was: string, text: string) => { try { await navigator.clipboard.writeText(text); setDa(was); setTimeout(() => setDa(""), 1800); } catch { /* ohne Zwischenablage bleibt der Text markierbar */ } };
  return (
    <div className={s.wahl}>
      <div className={s.kis} role="tablist" aria-label="KI wählen">
        {KIS.map((k, i) => <button key={k.id} id={`ki-tab-${k.id}`} type="button" role="tab" aria-selected={i === n} aria-controls={`ki-feld-${k.id}`} onClick={() => setN(i)}><i style={{ color: k.ton }}><BrandLogo id={k.id} size={24} /></i><b>{BRAND_NAME[k.id]}</b></button>)}
      </div>
      <div className={s.rechts}>
        <div className={s.felder}>
          {KIS.map((k, i) => (
            <div key={k.id} id={`ki-feld-${k.id}`} role="tabpanel" aria-labelledby={`ki-tab-${k.id}`} className={s.feld} data-da={i === n || undefined} inert={i !== n}>
              <ol>{k.schritte.map(([h, p], j) => <li key={h}><i aria-hidden>{j + 1}</i><div><h3>{h}</h3><p>{p}</p></div></li>)}</ol>
              {k.hinweis && <p className={s.hinweis}>{k.hinweis}</p>}
            </div>
          ))}
        </div>
        <div className={s.adresse}>
          <code>{url}</code>
          <button type="button" className={g.start} onClick={() => kopiere("url", url)}>{da === "url" ? "Kopiert" : "Adresse kopieren"}</button>
          {KIS[n].link && <a className={g.zweite} href={KIS[n].link} target="_blank" rel="noopener noreferrer">{BRAND_NAME[KIS[n].id]} öffnen</a>}
          {token && <button type="button" className={g.zweite} onClick={() => kopiere("code", code)}>{da === "code" ? "Kopiert" : "Konfiguration kopieren"}</button>}
        </div>
        {token && <pre className={s.code}>{code}</pre>}
      </div>
    </div>
  );
}
