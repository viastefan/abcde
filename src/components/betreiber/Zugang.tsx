"use client";

import { useState } from "react";
import { tun } from "./rufen";
import s from "./betreiber.module.css";

const Ziffern = ({ wert, setze, name, frei }: { wert: string; setze: (v: string) => void; name: string; frei?: boolean }) => (
  <input className={s.code} inputMode={frei ? "text" : "numeric"} autoComplete="one-time-code" autoFocus maxLength={frei ? 11 : 6} value={wert} onChange={(e) => setze(frei ? e.target.value.toUpperCase() : e.target.value.replace(/\D/g, ""))} placeholder={frei ? "XXXXX-XXXXX" : "6 Ziffern"} aria-label={name} />
);

/** Jedes Öffnen: Code aus der Authenticator-App, im Notfall ein Ersatz-Code. */
export function Oeffnen({ fertig }: { fertig: () => void }) {
  const [code, setCode] = useState(""), [ersatz, setErsatz] = useState(false), [warten, setWarten] = useState(false), [fehler, setFehler] = useState("");
  async function los(e: React.FormEvent) {
    e.preventDefault();
    if (warten) return;
    setWarten(true); setFehler("");
    const r = await tun({ tun: "anmelden", code });
    setWarten(false);
    if (r.ok) fertig(); else { setCode(""); setFehler(r.fehler); }
  }
  return (
    <main className={s.seite}><form className={s.tuer} onSubmit={los}>
      <h1>{ersatz ? "Ersatz-Code" : "Code aus deiner App"}</h1>
      <p>{ersatz ? "Einer der acht Codes vom Einrichten. Jeder gilt genau einmal." : "Öffne deine Authenticator-App und tipp die sechs Ziffern bei Stundello Betreiber ein."}</p>
      <Ziffern key={String(ersatz)} wert={code} setze={setCode} name={ersatz ? "Ersatz-Code" : "Code"} frei={ersatz} />
      {fehler && <p className={s.fehler} role="alert">{fehler}</p>}
      <button type="submit" className={s.haupt} disabled={warten || code.length < (ersatz ? 10 : 6)}>{warten ? "Moment" : "Öffnen"}</button>
      <button type="button" className={s.wort} onClick={() => { setErsatz(!ersatz); setCode(""); setFehler(""); }}>{ersatz ? "Doch mit der App" : "Handy nicht da?"}</button>
    </form></main>
  );
}

/** Einmal am Anfang: Postfach beweisen, App verbinden, Ersatz-Codes sichern. */
export function Einrichten({ me, fertig }: { me: string; fertig: () => void }) {
  const [schritt, setSchritt] = useState<"start" | "mail" | "app" | "ersatz">("start");
  const [code, setCode] = useState(""), [warten, setWarten] = useState(false), [fehler, setFehler] = useState("");
  const [app, setApp] = useState<{ secret: string; qr: { n: number; d: string } } | null>(null), [ersatz, setErsatz] = useState<string[]>([]), [kopiert, setKopiert] = useState(false);
  async function los(e: React.FormEvent) {
    e.preventDefault();
    if (warten) return;
    if (schritt === "ersatz") return fertig();
    setWarten(true); setFehler("");
    const r = await tun<{ secret: string; qr: { n: number; d: string }; ersatz: string[] }>(schritt === "start" ? { tun: "mail" } : { tun: schritt === "mail" ? "einrichten" : "fertig", code });
    setWarten(false); setCode("");
    if (!r.ok) return setFehler(r.fehler);
    if (schritt === "start") setSchritt("mail");
    else if (schritt === "mail") { setApp(r.d); setSchritt("app"); }
    else { setErsatz(r.d.ersatz); setApp(null); setSchritt("ersatz"); }
  }
  const TEXT = {
    start: ["Zweiten Schutz einrichten", "Hier liegen Daten aller Kunden. Deshalb öffnet sich dieser Bereich nur mit deinem Konto und einer Authenticator-App, zum Beispiel Passwörter von Apple oder Google Authenticator.", "Code per Mail schicken"],
    mail: ["Code aus deinem Postfach", `Er ging gerade an ${me}.`, "Weiter"],
    app: ["App verbinden", "Scann das Bild mit deiner Authenticator-App. Danach tippst du die sechs Ziffern ein, die sie zeigt.", "Verbinden"],
    ersatz: ["Ersatz-Codes sichern", "Falls dein Handy weg ist. Jeder gilt einmal, und du siehst sie nur jetzt. Leg sie in deinen Passwort-Manager.", "Habe ich gesichert"],
  }[schritt];
  return (
    <main className={s.seite}><form className={s.tuer} onSubmit={los}>
      <h1>{TEXT[0]}</h1><p>{TEXT[1]}</p>
      {schritt === "app" && app && <>
        <svg className={s.qr} viewBox={`-3 -3 ${app.qr.n + 6} ${app.qr.n + 6}`} role="img" aria-label="QR-Code für die Authenticator-App" shapeRendering="crispEdges"><rect x={-3} y={-3} width={app.qr.n + 6} height={app.qr.n + 6} fill="#fff" /><path d={app.qr.d} fill="#0a0a0a" /></svg>
        <p className={s.schluessel}><span>Am selben Handy? Diesen Schlüssel eintippen:</span><code>{app.secret.match(/.{1,4}/g)?.join(" ")}</code></p>
      </>}
      {schritt === "ersatz" && <>
        <ol className={s.ersatz}>{ersatz.map((c) => <li key={c}>{c}</li>)}</ol>
        <button type="button" className={s.leise} onClick={() => void navigator.clipboard.writeText(ersatz.join("\n")).then(() => setKopiert(true)).catch(() => undefined)}>{kopiert ? "Kopiert" : "Alle kopieren"}</button>
      </>}
      {(schritt === "mail" || schritt === "app") && <Ziffern key={schritt} wert={code} setze={setCode} name="Code" />}
      {fehler && <p className={s.fehler} role="alert">{fehler}</p>}
      <button type="submit" className={s.haupt} disabled={warten || ((schritt === "mail" || schritt === "app") && code.length !== 6)}>{warten ? "Moment" : TEXT[2]}</button>
    </form></main>
  );
}
