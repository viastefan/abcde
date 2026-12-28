"use client";

import { useCallback, useEffect, useState } from "react";
import type { Anfrage } from "@/lib/anfragen";
import { KONTAKT_MAIL } from "@/lib/kontakt";
import { pushEinschalten, pushMoeglich } from "@/lib/push-client";

/**
 * Anfragen und Support fürs Team (Stefan, 28.12.2026), gebaut fürs iPhone: vom Push hierher, fertige Antwort lesen,
 * ändern oder so abschicken. Es geht nie etwas ohne den Tipp auf „Senden" raus.
 */
const post = async (url: string, body: unknown) => {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const d = await r?.json().catch(() => null);
  return { ok: Boolean(r?.ok), status: r?.status || 0, d: d || {}, fehler: d?.error || "Gerade nicht erreichbar. Bitte noch einmal." };
};

export function Anmelden({ titel = "Anfragen" }: { titel?: string }) {
  const [mail, setMail] = useState(KONTAKT_MAIL);
  const [code, setCode] = useState("");
  const [warten, setWarten] = useState(false);
  const [da, setDa] = useState(false);
  const [fehler, setFehler] = useState("");
  async function los(e: React.FormEvent) {
    e.preventDefault();
    if (warten) return;
    setWarten(true); setFehler("");
    const email = mail.trim().toLowerCase();
    const r = da ? await post("/api/auth/code/verify", { email, code, name: "Stundello Team" }) : await post("/api/auth/code/request", { email });
    setWarten(false);
    if (!r.ok) return setFehler(r.fehler);
    if (da) window.location.reload(); else setDa(true);
  }
  return (
    <main className="wl anf">
      <h1>{da ? "Dein Code" : titel}</h1>
      <form className="anf-an" onSubmit={los}>
        {da
          ? <input key="code" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="6 Ziffern" aria-label="Code" />
          : <input key="mail" type="email" autoComplete="email" value={mail} onChange={(e) => setMail(e.target.value)} aria-label="E-Mail" />}
        {fehler && <p className="wl-fehler" role="alert">{fehler}</p>}
        <button type="submit" disabled={warten || (da ? code.length !== 6 : !mail.includes("@"))}>{da ? "Anmelden" : "Code schicken"}</button>
      </form>
    </main>
  );
}

/** Push: eine Karte, solange er auf diesem Gerät aus ist. Danach ist sie weg. */
function PushKarte() {
  const [stand, setStand] = useState<"" | "home" | "aus" | "an" | "verboten" | "fehlt">("");
  const [key, setKey] = useState("");
  const [warten, setWarten] = useState(false);
  const [text, setText] = useState("");
  useEffect(() => {
    void (async () => {
      const iphone = /iPhone|iPad/.test(navigator.userAgent);
      const alsApp = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
      if (iphone && !alsApp) return setStand("home");
      if (!pushMoeglich()) return setStand("fehlt");
      const d = await fetch("/api/push", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (!d?.publicKey || !d.configured) return setStand("fehlt");
      setKey(d.publicKey);
      if (Notification.permission === "denied") return setStand("verboten");
      setStand("aus");
      const sub = await navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).catch(() => null);
      if (sub && Notification.permission === "granted") {
        // Gerät kennt den Push schon: still wieder anmelden, falls der Server es vergessen hat.
        await pushEinschalten(d.publicKey).catch(() => null);
        setStand("an");
      }
    })();
  }, []);
  async function an() {
    setWarten(true); setText("");
    const r = await pushEinschalten(key).catch(() => null);
    if (r?.stand === "an") {
      const probe = await post("/api/push", { action: "test" });
      setText(probe.d.sent > 0 ? "Push ist an. Die Probe ist unterwegs." : "Push ist an, die Probe kam nicht durch. Schalte ihn in den iPhone-Einstellungen einmal aus und wieder ein.");
      setStand("an");
    } else if (r?.stand === "verboten") setStand("verboten");
    else setText("Das hat nicht geklappt. Bitte noch einmal.");
    setWarten(false);
  }
  const satz = { home: "Tippe in Safari auf Teilen und dann auf „Zum Home-Bildschirm“. Öffne „Anfragen“ von dort, dann geht Push.", aus: "Bei jeder Anfrage sofort Bescheid", verboten: "Push ist gesperrt. Erlaube ihn in den Einstellungen unter Mitteilungen, Anfragen.", fehlt: "Dieser Browser kann keinen Push." }[stand as "home"];
  if (!stand || (stand === "an" && !text)) return null;
  return (
    <section className="anf-push" role="status">
      <p>{text || satz}</p>
      {stand === "aus" && <button type="button" disabled={warten} onClick={() => void an()}>Push einschalten</button>}
    </section>
  );
}

const wann = (iso: string) => {
  const d = new Date(iso), h = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  return `${d.toDateString() === new Date().toDateString() ? "Heute" : d.toLocaleDateString("de-DE", { day: "numeric", month: "long" })}, ${h} Uhr`;
};
const waNummer = (t: string) => t.replace(/[^\d+]/g, "").replace(/^\+|^00/, "").replace(/^0/, "49");

export default function Anfragen({ drin }: { drin: boolean }) {
  const [alle, setAlle] = useState<Anfrage[] | null>(null);
  const [fertig, setFertig] = useState(false);
  const [offen, setOffen] = useState<{ id: string; text: string } | null>(null);
  const [warten, setWarten] = useState(false);
  const [fehler, setFehler] = useState("");
  const [ok, setOk] = useState("");
  const laden = useCallback(async () => {
    const r = await fetch("/api/anfragen", { cache: "no-store" }).catch(() => null);
    const d = await r?.json().catch(() => null);
    if (d?.anfragen) { setAlle(d.anfragen); setFehler(""); } else setFehler(d?.error || "Gerade nicht erreichbar.");
  }, []);
  useEffect(() => {
    if (!drin) return;
    void laden();
    // Vom Push zurück in die offene Seite: neu holen. Kein Takt im Hintergrund.
    const on = () => { if (document.visibilityState === "visible") void laden(); };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, [drin, laden]);
  if (!drin) return <Anmelden />;

  async function tun(body: { id: string; text?: string; fertig?: boolean }, danach = "") {
    if (warten) return;
    setWarten(true); setFehler(""); setOk("");
    const r = await post("/api/anfragen", body);
    setWarten(false);
    if (!r.ok) return setFehler(r.fehler);
    setOffen(null);
    setOk(body.text && !r.d.raus ? "Die Mail wartet noch und geht gleich von selbst raus." : danach);
    void laden();
  }
  const liste = (alle || []).filter((a) => a.fertig === fertig);
  return (
    <main className="wl anf">
      <h1>Anfragen</h1>
      <PushKarte />
      <div className="wl-tabs" role="tablist">
        {[false, true].map((f) => <button key={String(f)} type="button" role="tab" aria-selected={fertig === f} onClick={() => { setFertig(f); setOffen(null); }}>{f ? "Fertig" : "Offen"}<i>{(alle || []).filter((a) => a.fertig === f).length}</i></button>)}
      </div>
      {fehler && <p className="wl-fehler" role="alert">{fehler}</p>}
      {ok && <p className="anf-ok" role="status">{ok}</p>}
      {alle && !liste.length && <p className="wl-leer">{fertig ? "Noch nichts abgehakt." : "Alles beantwortet."}</p>}
      <ul>
        {liste.map((a) => (
          <li key={a.id}>
            <div className="wl-kopf"><b>{a.name}</b><span>{wann(a.createdAt)}</span></div>
            <p className="anf-thema">{a.thema}{a.firma ? `, ${a.firma}` : ""}</p>
            {a.termin && <p>Wunschtermin: {a.termin}</p>}
            {a.text && <p>{a.text}</p>}
            {a.technik && <p className="wl-auftrag">{a.technik}</p>}
            <p>{a.kontakt}</p>
            {a.antwort && <p className="wl-auftrag">{a.antwort.text}</p>}
            {offen?.id === a.id ? (
              <div className="wl-nein">
                <textarea rows={9} value={offen.text} onChange={(e) => setOffen({ id: a.id, text: e.target.value })} aria-label="Antwort" />
                {a.kontaktArt === "email"
                  ? <button type="button" disabled={warten || offen.text.trim().length < 10 || offen.text.includes("[Deine Antwort]")} onClick={() => void tun({ id: a.id, text: offen.text }, "Antwort ist raus.")}>Senden</button>
                  : <a className="anf-haupt" href={`https://wa.me/${waNummer(a.kontakt)}?text=${encodeURIComponent(offen.text)}`} target="_blank" rel="noopener noreferrer">In WhatsApp öffnen</a>}
                <button type="button" className="is-leise" onClick={() => setOffen(null)}>Abbrechen</button>
              </div>
            ) : (
              <div className="wl-akt">
                <button type="button" className="is-leise" onClick={() => { setOk(""); setOffen({ id: a.id, text: a.vorschlag }); }}>{a.antwort ? "Noch einmal antworten" : "Antworten"}</button>
                {a.kontaktArt === "phone" && <a className="anf-leise" href={`tel:${a.kontakt.replace(/[^\d+]/g, "")}`}>Anrufen</a>}
                <button type="button" className="is-leise" disabled={warten} onClick={() => void tun({ id: a.id, fertig: !a.fertig })}>{a.fertig ? "Wieder öffnen" : a.thema === "Meldung aus der App" ? "Behoben, Bescheid geben" : "Erledigt"}</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
