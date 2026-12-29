"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Anfrage, AnfrageStand } from "@/lib/anfragen";
import { KONTAKT_MAIL } from "@/lib/kontakt";
import { pushEinschalten, pushMoeglich } from "@/lib/push-client";
import "@/app/styles/anfragen.css";

/**
 * Postfach fürs Team (Stefan, 28.12.2026, 15:49: „komplett ausarbeiten, viel moderner"). Am Rechner links die Leute, rechts das
 * Gespräch, am Handy nacheinander. Eine Person ist ein Gespräch, auch wenn sie mehrmals schreibt. Der Push öffnet genau ihres
 * (`?id=`). Es geht nie etwas ohne den Tipp auf „Senden" raus.
 */
const post = async (url: string, body: unknown) => {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const d = await r?.json().catch(() => null);
  return { ok: Boolean(r?.ok), status: r?.status || 0, d: d || {}, fehler: d?.error || "Gerade nicht erreichbar. Bitte noch einmal." };
};
const LUECKE = "[Deine Antwort]";
const BREIT = "(min-width: 900px)";

/* eslint-disable-next-line @next/next/no-img-element */
const Zeichen = ({ h }: { h: number }) => <img src="/brand/stundello-s-stahl.png?v=8" alt="Stundello" width={Math.round(h * 0.76)} height={h} draggable={false} />;
const Ico = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
const HAKEN = "M5 12.8l4.4 4.2L19 7.5", ZURUECK = "M15 18l-6-6 6-6", TELEFON = "M6.5 4h3l1.4 4-2 1.4a12 12 0 0 0 5.7 5.7l1.4-2 4 1.4v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 6.2 2 2 0 0 1 6.5 4z", OFFEN = "M4 12a8 8 0 1 0 2.6-5.9M4 4.5V9h4.5";

/* ── Anmelden ── */

/** Auch vor dem Betreiber-Bereich (betreiber/page.tsx). */
export function Anmelden({ titel = "Anfragen", satz = "Hier liest und beantwortest du alles, was Kunden an Stundello schreiben." }: { titel?: string; satz?: string }) {
  const [mail, setMail] = useState(KONTAKT_MAIL);
  const [code, setCode] = useState("");
  const [warten, setWarten] = useState(false);
  const [da, setDa] = useState(false);
  const [fehler, setFehler] = useState("");
  const email = mail.trim().toLowerCase();
  async function holen() {
    setWarten(true); setFehler("");
    const r = await post("/api/auth/code/request", { email });
    setWarten(false);
    if (r.ok) { setCode(""); setDa(true); } else setFehler(r.fehler);
  }
  async function rein(c: string) {
    setWarten(true); setFehler("");
    const r = await post("/api/auth/code/verify", { email, code: c, name: "Stundello Team" });
    if (r.ok) return window.location.reload();
    setWarten(false); setCode(""); setFehler(r.fehler);
  }
  return (
    <main className="anf-rein">
      <form onSubmit={(e) => { e.preventDefault(); if (!warten) void (da ? code.length === 6 && rein(code) : holen()); }}>
        <Zeichen h={46} />
        <h1>{da ? "Dein Code" : titel}</h1>
        <p>{da ? <>Er liegt im Postfach von <b>{email}</b>.</> : satz}</p>
        {da ? (
          <label className="anf-code">
            <input inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} value={code} disabled={warten} aria-label="Code, 6 Ziffern"
              onChange={(e) => { const c = e.target.value.replace(/\D/g, ""); setCode(c); if (c.length === 6) void rein(c); }} />
            {[0, 1, 2, 3, 4, 5].map((i) => <i key={i} aria-hidden data-da={i === code.length || undefined}>{code[i] || ""}</i>)}
          </label>
        ) : <input type="email" autoComplete="email" value={mail} onChange={(e) => setMail(e.target.value)} aria-label="E-Mail" />}
        {fehler && <p className="anf-fehler" role="alert">{fehler}</p>}
        {da
          ? <div className="anf-neben"><button type="button" disabled={warten} onClick={() => void holen()}>Neuer Code</button><button type="button" disabled={warten} onClick={() => { setDa(false); setFehler(""); }}>Andere E-Mail</button></div>
          : <button type="submit" className="anf-haupt" disabled={warten || !mail.includes("@")}>{warten ? "Moment" : "Code schicken"}</button>}
      </form>
    </main>
  );
}

/* ── Push: eine Zeile, solange er auf diesem Gerät aus ist ── */

function PushZeile() {
  const [stand, setStand] = useState<"" | "home" | "aus" | "an" | "verboten">("");
  const [key, setKey] = useState("");
  const [warten, setWarten] = useState(false);
  const [text, setText] = useState("");
  const [iphone, setIphone] = useState(false);
  useEffect(() => {
    void (async () => {
      const ios = /iPhone|iPad/.test(navigator.userAgent);
      setIphone(ios);
      const alsApp = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
      if (ios && !alsApp) return setStand("home");
      if (!pushMoeglich()) return;
      const d = await fetch("/api/push", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (!d?.publicKey || !d.configured) return;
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
      setText(probe.d.sent > 0 ? "Push ist an. Die Probe ist unterwegs." : `Push ist an, die Probe kam nicht durch. Schalte ihn in den Einstellungen ${iphone ? "vom iPhone " : "vom Browser "}einmal aus und wieder ein.`);
      setStand("an");
    } else if (r?.stand === "verboten") setStand("verboten");
    else setText("Das hat nicht geklappt. Bitte noch einmal.");
    setWarten(false);
  }
  const satz = {
    home: "Für Push: in Safari auf Teilen, dann „Zum Home-Bildschirm“. Danach von dort öffnen.",
    aus: "Bei jeder Anfrage sofort Bescheid",
    verboten: iphone ? "Push ist gesperrt. Erlaube ihn in den Einstellungen unter Mitteilungen, Anfragen." : "Push ist gesperrt. Erlaube Mitteilungen links neben der Adresse.",
    an: "", "": "",
  }[stand];
  if (!stand || (stand === "an" && !text)) return null;
  return (
    <div className="anf-push" role="status">
      <p>{text || satz}</p>
      {stand === "aus" && <button type="button" disabled={warten} onClick={() => void an()}>Einschalten</button>}
    </div>
  );
}

/* ── Gespräche ── */

const STAND: Record<AnfrageStand, string> = { neu: "Neu", beantwortet: "Beantwortet", erledigt: "Erledigt" };
type Beitrag = { von: "kunde" | "team"; text: string; at: string; thema?: string };
/** `alle` neueste zuerst. Der Stand des Gesprächs ist der Stand der neuesten Anfrage. */
type Gespraech = { key: string; neu: Anfrage; alle: Anfrage[]; stand: AnfrageStand; zuletzt: string; verlauf: Beitrag[]; angaben: [string, string][] };

function gespraeche(liste: Anfrage[]): Gespraech[] {
  const m = new Map<string, Anfrage[]>();
  for (const a of liste) {
    const k = a.kontaktArt === "phone" ? a.kontakt.replace(/[^\d+]/g, "") : a.kontakt.toLowerCase();
    m.set(k, [...(m.get(k) || []), a]);
  }
  return [...m].map(([key, alle]) => {
    const verlauf = alle.flatMap((a): Beitrag[] => [
      { von: "kunde", text: a.text, at: a.createdAt, thema: a.thema },
      ...a.antworten.map((x): Beitrag => ({ von: "team", text: x.text, at: x.at })),
    ]).sort((a, b) => a.at.localeCompare(b.at));
    const angaben = new Map<string, string>();
    for (const a of alle) for (const [k, v] of a.angaben) if (!angaben.has(k)) angaben.set(k, v);
    return { key, neu: alle[0], alle, stand: alle[0].stand, zuletzt: verlauf[verlauf.length - 1].at, verlauf, angaben: [...angaben] };
  }).sort((a, b) => b.zuletzt.localeCompare(a.zuletzt));
}

const uhr = (d: Date) => d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
const tag = (d: Date) => {
  const vor = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return vor === 0 ? "Heute" : vor === 1 ? "Gestern" : d.toLocaleDateString("de-DE", { day: "numeric", month: "long", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
};
const kurzWann = (iso: string) => { const d = new Date(iso), t = tag(d); return t === "Heute" ? uhr(d) : t; };
const wann = (iso: string) => { const d = new Date(iso); return `${tag(d)}, ${uhr(d)} Uhr`; };
const waNummer = (t: string) => t.replace(/[^\d+]/g, "").replace(/^\+|^00/, "").replace(/^0/, "49");
const initialen = (n: string) => n.trim().split(/\s+/).filter(Boolean).map((w) => w[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join("").toUpperCase() || "?";
const vorschau = (g: Gespraech) => { const b = g.verlauf[g.verlauf.length - 1]; return b.von === "team" ? `Du: ${b.text.replace(/\s+/g, " ")}` : b.text || b.thema || ""; };

function Antwort({ g, entwurf, setEntwurf, warten, senden, zu }: { g: Gespraech; entwurf: string; setEntwurf: (t: string) => void; warten: boolean; senden: () => void; zu: () => void }) {
  const feld = useRef<HTMLTextAreaElement>(null);
  const mail = g.neu.kontaktArt === "email", luecke = entwurf.includes(LUECKE), ok = !luecke && entwurf.trim().length >= 10;
  // Das Feld wächst mit dem Text.
  useEffect(() => { const f = feld.current; if (f) { f.style.height = "auto"; f.style.height = `${f.scrollHeight + 2}px`; } }, [entwurf]);
  /** Fehlt noch der eigene Satz, ist die Stelle schon markiert: einfach lostippen. */
  const markieren = () => { const f = feld.current, i = entwurf.indexOf(LUECKE); if (f && i >= 0) window.setTimeout(() => f.setSelectionRange(i, i + LUECKE.length), 0); };
  return (
    <div className="anf-schreiben">
      <div className="anf-von">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/mail-stefan.png" alt="" width={30} height={30} />
        <b>Stefan von Stundello</b>
        <button type="button" onClick={zu}>Abbrechen</button>
      </div>
      <textarea ref={feld} rows={6} value={entwurf} onFocus={markieren} onChange={(e) => setEntwurf(e.target.value)} aria-label="Antwort"
        onKeyDown={(e) => { if (mail && ok && !warten && e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); senden(); } }} />
      <div className="anf-los">
        {luecke && <button type="button" className="anf-leise" onClick={() => { feld.current?.focus(); markieren(); }}>Antwort ergänzen</button>}
        {mail
          ? <button type="button" className="anf-haupt" disabled={warten || !ok} onClick={senden}>{warten ? "Sendet" : "Senden"}</button>
          : <a className="anf-haupt" aria-disabled={!ok} href={ok ? `https://wa.me/${waNummer(g.neu.kontakt)}?text=${encodeURIComponent(entwurf)}` : undefined} target="_blank" rel="noopener noreferrer">In WhatsApp öffnen</a>}
      </div>
    </div>
  );
}

export default function Anfragen({ drin }: { drin: boolean }) {
  const [liste, setListe] = useState<Anfrage[] | null>(null);
  const [stand, setStand] = useState<AnfrageStand>("neu");
  const [wahl, setWahl] = useState("");
  const [breit, setBreit] = useState(false);
  const [schreibt, setSchreibt] = useState<Record<string, boolean>>({});
  const [entwuerfe, setEntwuerfe] = useState<Record<string, string>>({});
  const [warten, setWarten] = useState(false);
  const [fehler, setFehler] = useState("");
  const [ok, setOk] = useState("");
  const alle = useMemo(() => gespraeche(liste || []), [liste]);
  const ziel = useRef("");

  const laden = useCallback(async () => {
    const r = await fetch("/api/anfragen", { cache: "no-store" }).catch(() => null);
    const d = await r?.json().catch(() => null);
    if (d?.anfragen) { setListe(d.anfragen); setFehler(""); } else setFehler(d?.error || "Gerade nicht erreichbar.");
  }, []);

  useEffect(() => {
    if (!drin) return;
    const mq = window.matchMedia(BREIT), weite = () => setBreit(mq.matches);
    weite(); mq.addEventListener("change", weite);
    ziel.current = new URLSearchParams(window.location.search).get("id") || "";
    void laden();
    // Vom Push zurück in die offene Seite: neu holen. Kein Takt im Hintergrund.
    const da = () => { if (document.visibilityState === "visible") void laden(); };
    const push = (e: MessageEvent) => { if (e.data?.type === "push-ziel") { ziel.current = new URL(e.data.url, window.location.origin).searchParams.get("id") || ""; void laden(); } };
    // Zurück-Wischen am Handy führt vom Gespräch zur Liste.
    const zurueck = () => setWahl(window.history.state?.anfrage || "");
    document.addEventListener("visibilitychange", da);
    window.addEventListener("popstate", zurueck);
    navigator.serviceWorker?.addEventListener("message", push);
    return () => { mq.removeEventListener("change", weite); document.removeEventListener("visibilitychange", da); window.removeEventListener("popstate", zurueck); navigator.serviceWorker?.removeEventListener("message", push); };
  }, [drin, laden]);

  // Vom Push oder aus der Mail: genau dieses Gespräch öffnen.
  useEffect(() => {
    const g = ziel.current && alle.find((x) => x.alle.some((a) => a.id === ziel.current));
    if (!g) return;
    ziel.current = "";
    setStand(g.stand); setWahl(g.key);
    window.history.replaceState(null, "", "/anfragen");
    window.history.pushState({ anfrage: g.key }, "", "/anfragen");
  }, [alle]);
  useEffect(() => { if (!ok) return; const t = window.setTimeout(() => setOk(""), 5000); return () => window.clearTimeout(t); }, [ok]);

  // Ein Gespräch beginnt beim neuesten Beitrag, wie in jedem Chat.
  const lauf = useRef<HTMLDivElement>(null), beitraege = alle.find((x) => x.key === wahl)?.verlauf.length || 0;
  useEffect(() => { if (beitraege > 1) lauf.current?.querySelector("ol > li:last-child")?.scrollIntoView({ block: breit ? "end" : "center" }); }, [wahl, beitraege, breit]);

  if (!drin) return <Anmelden />;

  const sicht = alle.filter((g) => g.stand === stand);
  // Am Rechner ist immer etwas offen, am Handy erst nach dem Antippen.
  const g = alle.find((x) => x.key === wahl) || (breit ? sicht[0] : undefined);
  const offen = (k: string) => { setWahl(k); setFehler(""); if (breit) window.history.replaceState({ anfrage: k }, ""); else { window.history.pushState({ anfrage: k }, ""); window.scrollTo(0, 0); } };
  const zurListe = () => { if (window.history.state?.anfrage) window.history.back(); else setWahl(""); };

  async function tun(bodies: { id: string; text?: string; fertig?: boolean }[], danach: string, nach: AnfrageStand) {
    if (warten || !g) return;
    setWarten(true); setFehler(""); setOk("");
    let raus = true;
    for (const b of bodies) {
      const r = await post("/api/anfragen", b);
      if (!r.ok) { setWarten(false); setFehler(r.fehler); return void laden(); }
      if (b.text && !r.d.raus) raus = false;
    }
    setSchreibt((s) => ({ ...s, [g.key]: false }));
    setEntwuerfe((e) => { const n = { ...e }; delete n[g.key]; return n; });
    await laden();
    setWarten(false);
    setOk(raus ? danach : "Die Mail wartet noch und geht gleich von selbst raus.");
    if (nach === "erledigt") { if (breit) setWahl(""); else zurListe(); } else { setStand(nach); setWahl(g.key); }
  }

  const erledigen = (x: Gespraech) => tun(x.alle.filter((a) => a.stand !== "erledigt").map((a) => ({ id: a.id, fertig: true })), "Erledigt.", "erledigt");
  const wieder = (x: Gespraech) => tun([{ id: x.neu.id, fertig: false }], "Wieder offen.", x.neu.antworten.length ? "beantwortet" : "neu");
  const ausApp = g?.alle.some((a) => a.quelle === "app" && a.stand !== "erledigt");
  const tippt = g ? schreibt[g.key] ?? (breit && g.stand === "neu") : false;

  return (
    <main className="anf" data-gespraech={g && wahl ? "" : undefined}>
      <section className="anf-links" aria-label="Alle Anfragen">
        <header><Zeichen h={26} /><h1>Anfragen</h1></header>
        <div className="anf-tabs" role="tablist">
          {(Object.keys(STAND) as AnfrageStand[]).map((s) => {
            const n = alle.filter((x) => x.stand === s).length;
            return <button key={s} type="button" role="tab" aria-selected={stand === s} onClick={() => { setStand(s); setWahl(""); }}>{STAND[s]}{n > 0 && <i>{n}</i>}</button>;
          })}
        </div>
        <PushZeile />
        {!g && fehler && <p className="anf-fehler" role="alert">{fehler}</p>}
        <ul>
          {sicht.map((x) => (
            <li key={x.key}>
              <button type="button" aria-current={x.key === g?.key || undefined} data-neu={x.stand === "neu" || undefined} onClick={() => offen(x.key)}>
                <span className="anf-kreis" aria-hidden>{initialen(x.neu.name)}</span>
                <span className="anf-zeile"><b>{x.neu.name}</b><time>{kurzWann(x.zuletzt)}</time></span>
                <span className="anf-thema">{x.neu.thema}</span>
                <span className="anf-vor">{vorschau(x) === x.neu.thema ? x.neu.kontakt : vorschau(x)}</span>
              </button>
            </li>
          ))}
        </ul>
        {liste && !sicht.length && (
          <div className="anf-leer">
            <b>{stand === "neu" ? "Alles beantwortet" : stand === "beantwortet" ? "Noch keine Antwort verschickt" : "Noch nichts erledigt"}</b>
            {stand === "neu" && <p>Schreibt jemand über die Website, den Chat oder „Hilfe holen“ in der App, steht es hier.</p>}
          </div>
        )}
      </section>

      <section className="anf-rechts" aria-label="Gespräch">
        {g ? (
          <>
            <header>
              <button type="button" className="anf-rund anf-zurueck" onClick={zurListe} aria-label="Zurück"><Ico d={ZURUECK} /></button>
              <span className="anf-kreis" aria-hidden>{initialen(g.neu.name)}</span>
              <div><h2>{g.neu.name}</h2><a href={g.neu.kontaktArt === "email" ? `mailto:${g.neu.kontakt}` : `tel:${g.neu.kontakt.replace(/[^\d+]/g, "")}`}>{g.neu.kontakt}</a></div>
              {g.neu.kontaktArt === "phone" && <a className="anf-leise" href={`tel:${g.neu.kontakt.replace(/[^\d+]/g, "")}`}><Ico d={TELEFON} /><span>Anrufen</span></a>}
              {g.stand === "erledigt"
                ? <button type="button" className="anf-leise" disabled={warten} onClick={() => void wieder(g)}><Ico d={OFFEN} /><span>Wieder öffnen</span></button>
                : <button type="button" className="anf-leise" disabled={warten} onClick={() => void erledigen(g)} title={ausApp ? "Die Person bekommt Bescheid, dass es behoben ist" : undefined}><Ico d={HAKEN} /><span>{ausApp ? <>Behoben<s>, Bescheid geben</s></> : "Erledigt"}</span></button>}
            </header>
            <div className="anf-lauf" key={g.key} ref={lauf}>
              <div className="anf-mitte">
                <dl>
                  <div><dt>Stand</dt><dd><em data-stand={g.stand}>{STAND[g.stand]}</em></dd></div>
                  <div><dt>Kommt über</dt><dd>{g.neu.quelle === "app" ? "App" : "Website"}</dd></div>
                  {g.angaben.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                </dl>
                <ol>
                  {g.verlauf.map((b, i) => (
                    <li key={i} data-von={b.von}>
                      <p className="anf-kopf"><b>{b.von === "team" ? "Du" : b.thema}</b><time>{wann(b.at)}</time></p>
                      {b.text && <p className="anf-text">{b.text}</p>}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
            <footer>
              {fehler && <p className="anf-fehler" role="alert">{fehler}</p>}
              {tippt
                ? <Antwort key={g.key} g={g} entwurf={entwuerfe[g.key] ?? g.neu.vorschlag} setEntwurf={(t) => setEntwuerfe((e) => ({ ...e, [g.key]: t }))} warten={warten}
                    senden={() => void tun([{ id: g.neu.id, text: entwuerfe[g.key] ?? g.neu.vorschlag }], "Antwort ist raus.", "beantwortet")} zu={() => setSchreibt((s) => ({ ...s, [g.key]: false }))} />
                : <button type="button" className="anf-haupt" onClick={() => setSchreibt((s) => ({ ...s, [g.key]: true }))}>{g.neu.antworten.length ? "Noch einmal antworten" : "Antworten"}</button>}
            </footer>
          </>
        ) : liste && <div className="anf-leer"><Zeichen h={44} /><b>Kein Gespräch offen</b><p>Links stehen alle, die an Stundello geschrieben haben.</p></div>}
      </section>
      {ok && <p className="anf-ok" role="status"><Ico d={HAKEN} />{ok}</p>}
    </main>
  );
}
