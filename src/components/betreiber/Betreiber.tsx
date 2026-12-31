"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KontoDetail, KontoZeile, MailZeile, Uebersicht } from "@/lib/betreiber-daten";
import { Einrichten, Oeffnen } from "./Zugang";
import { holen, tun } from "./rufen";
import s from "./betreiber.module.css";

/**
 * Betreiber-Bereich (Stefan, 28.12.2026): wer sich angemeldet hat, welche Firmen es gibt, ob Mails ankommen, wer hier was angesehen hat.
 * Regeln und was hier nie steht: lib/betreiber.ts. Texte nur deutsch, ihn sieht nur Stundello selbst.
 */
type Reiter = "heute" | "konten" | "firmen" | "mails" | "protokoll";
const REITER: { id: Reiter; name: string }[] = [{ id: "heute", name: "Übersicht" }, { id: "konten", name: "Konten" }, { id: "firmen", name: "Firmen" }, { id: "mails", name: "Mails" }, { id: "protokoll", name: "Protokoll" }];
type Zeile = { id: string; at: string; art: string; von: string; was?: string; geraet: string; ip: string };

const tag = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso), k = (x: Date) => x.toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  const zeit = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  if (k(d) === k(new Date())) return `Heute, ${zeit}`;
  if (k(d) === k(new Date(Date.now() - 86400_000))) return `Gestern, ${zeit}`;
  return d.toLocaleDateString("de-DE", { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric", timeZone: "Europe/Berlin" });
};
const MAILSTAND = { pending: "Wartet", failed: "Nicht raus" } as const;
const passt = (q: string, ...v: (string | undefined)[]) => !q || v.some((x) => x?.toLowerCase().includes(q));

export default function Betreiber({ stand, me }: { stand: "zu" | "neu" | "code" | "drin"; me: string }) {
  const [wo, setWo] = useState(stand);
  if (wo === "zu") return <main className={s.seite}><div className={s.tuer}><h1>Noch zu</h1><p>In Vercel fehlt ein langer AUTH_SECRET. Ohne ihn ließen sich Anmeldungen fälschen, deshalb öffnet sich hier nichts.</p></div></main>;
  if (wo === "neu") return <Einrichten me={me} fertig={() => setWo("drin")} />;
  if (wo === "code") return <Oeffnen fertig={() => setWo("drin")} />;
  return <Drin raus={() => setWo("code")} />;
}

function Drin({ raus }: { raus: () => void }) {
  const [reiter, setReiter] = useState<Reiter>("heute");
  const [d, setD] = useState<Uebersicht | null>(null);
  const [prot, setProt] = useState<Zeile[] | null>(null);
  const [q, setQ] = useState("");
  const [fehler, setFehler] = useState("");
  const [offen, setOffen] = useState<KontoZeile | null>(null);
  const [frage, setFrage] = useState<null | { titel: string; text: string; taste: string; body: Record<string, unknown>; danach: (r: Response) => Promise<void> | void }>(null);

  const laden = useCallback(async () => {
    const r = await holen<Uebersicht>("");
    if (r.status === 401 || r.status === 404) return raus();
    if (r.ok) { setD(r.d); setFehler(""); } else setFehler(r.fehler);
  }, [raus]);
  useEffect(() => { void laden(); }, [laden]);
  useEffect(() => {
    if (reiter === "protokoll") void holen<{ zeilen: Zeile[] }>("?was=protokoll").then((r) => (r.ok ? setProt(r.d.zeilen) : r.status === 401 && raus()));
  }, [reiter, raus]);
  // Nach 30 Minuten ohne Tun ist die Sitzung am Server vorbei. Dann verschwinden die Daten auch vom Bildschirm.
  const uhr = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    const neu = () => { clearTimeout(uhr.current); uhr.current = setTimeout(raus, 29 * 60_000); };
    neu();
    for (const e of ["pointerdown", "keydown"]) window.addEventListener(e, neu);
    return () => { clearTimeout(uhr.current); for (const e of ["pointerdown", "keydown"]) window.removeEventListener(e, neu); };
  }, [raus]);

  const klein = q.trim().toLowerCase();
  const konten = useMemo(() => (d?.konten || []).filter((k) => passt(klein, k.name, k.email, k.firma, k.rolle)), [d, klein]);
  const firmen = useMemo(() => (d?.firmen || []).filter((f) => passt(klein, f.name, f.inhaber, f.tarif)), [d, klein]);
  const mails = useMemo(() => (d?.mails || []).filter((m) => passt(klein, m.an, m.betreff)), [d, klein]);
  const gescheitert = (d?.mails || []).filter((m) => m.stand === "failed").length;

  const export_ = (was: "konten" | "newsletter") => setFrage({
    titel: was === "konten" ? "Alle Konten laden" : "Newsletter laden", taste: "Laden", body: { tun: "export", was },
    text: "Die Liste enthält E-Mail-Adressen. Leg sie nur dort ab, wo niemand sonst hinkommt.",
    danach: async (r) => {
      const url = URL.createObjectURL(await r.blob()), a = document.createElement("a");
      a.href = url; a.download = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") || "")?.[1] || "stundello.csv"; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    },
  });

  return (
    <main className={s.seite}>
      <div className={s.rahmen}>
        <header className={s.kopf}>
          <h1>Betreiber</h1>
          <button type="button" className={s.leise} onClick={() => void tun({ tun: "abmelden" }).then(raus)}>Abmelden</button>
        </header>
        <div className={s.reiter} role="tablist">
          {REITER.map((r) => <button key={r.id} type="button" role="tab" aria-selected={reiter === r.id} onClick={() => { setReiter(r.id); setQ(""); }}>{r.name}{r.id === "mails" && gescheitert > 0 && <i>{gescheitert}</i>}</button>)}
        </div>
        {fehler && <p className={s.fehler} role="alert">{fehler}</p>}
        {!d ? !fehler && <Warten /> : (
          <>
            {reiter === "heute" && <Heute d={d} oeffnen={setOffen} geh={setReiter} />}
            {(reiter === "konten" || reiter === "firmen" || reiter === "mails") && (
              <div className={s.werkzeug}>
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={reiter === "konten" ? "Name, E-Mail oder Firma" : reiter === "firmen" ? "Firma oder Inhaber" : "Empfänger oder Betreff"} aria-label="Suchen" />
                {reiter === "konten" && <button type="button" className={s.leise} onClick={() => export_("konten")}>Als Tabelle</button>}
              </div>
            )}
            {reiter === "konten" && <Konten liste={konten} oeffnen={setOffen} />}
            {reiter === "firmen" && (firmen.length ? (
              <ul className={s.liste}>
                {firmen.map((f) => <li key={f.id}><div className={s.zeile}><Zeichen name={f.name} /><span className={s.wer}><b>{f.name}</b><em>{f.inhaber}</em></span><span className={s.mitte}>{f.leute} {f.leute === 1 ? "Person" : "Leute"}, {f.objekte} {f.objekte === 1 ? "Objekt" : "Objekte"}</span><span className={s.marke} data-an={f.tarif !== "Free"}>{f.tarif}</span><time>{tag(f.seit)}</time></div></li>)}
              </ul>) : <p className={s.leer}>Keine Firma gefunden.</p>)}
            {reiter === "mails" && <Mails liste={mails} neu={laden} />}
            {reiter === "protokoll" && (!prot ? <Warten /> : prot.length ? (
              <ul className={s.liste}>
                {prot.map((z) => <li key={z.id}><div className={s.zeile}><span className={s.wer}><b>{z.art}</b><em>{z.was || z.von}</em></span><span className={s.mitte}>{z.geraet}, {z.ip}</span><time>{tag(z.at)}</time></div></li>)}
              </ul>) : <p className={s.leer}>Noch nichts passiert.</p>)}
            {reiter === "heute" && d.newsletter.bestaetigt > 0 && <button type="button" className={s.leise} onClick={() => export_("newsletter")}>Newsletter-Liste laden</button>}
          </>
        )}
      </div>
      {offen && <Konto zeile={offen} zu={() => setOffen(null)} raus={raus} fragen={(f) => setFrage({ ...f, danach: async () => { setOffen(null); await laden(); } })} />}
      {frage && <Bestaetigen {...frage} zu={() => setFrage(null)} raus={raus} />}
    </main>
  );
}

const Warten = () => <p className={s.warten} role="status"><i />Wird geholt</p>;
/** Anfangsbuchstabe statt Bild: Fotos von Leuten braucht hier niemand. */
const Zeichen = ({ name }: { name: string }) => <i className={s.zeichen} aria-hidden>{(name.trim()[0] || "?").toUpperCase()}</i>;

function Heute({ d, oeffnen, geh }: { d: Uebersicht; oeffnen: (k: KontoZeile) => void; geh: (r: Reiter) => void }) {
  const summe = d.tage.reduce((a, b) => a + b, 0), hoch = Math.max(1, ...d.tage), zahlend = d.firmen.filter((f) => f.tarif !== "Free").length;
  const heute = d.tage[d.tage.length - 1];
  const raus = d.mails.filter((m) => m.stand === "failed").length, schlecht = d.technik.filter((t) => !t.ok);
  const karten: { zahl: number; name: string; geh?: Reiter; href?: string }[] = [
    { zahl: d.konten.length, name: "Konten", geh: "konten" }, { zahl: d.firmen.length, name: `Firmen, ${zahlend} bezahlt`, geh: "firmen" },
    { zahl: d.anfragen, name: "Offene Anfragen", href: "/anfragen" }, { zahl: raus, name: "Mails nicht raus", geh: "mails" },
  ];
  return (
    <>
      <section className={s.gross}>
        <div><b>{summe}</b><span>neue Konten in 30 Tagen{heute ? `, ${heute} davon heute` : ""}</span></div>
        <div className={s.balken} role="img" aria-label={`${summe} neue Konten in 30 Tagen`}>
          {d.tage.map((n, i) => <i key={i} style={{ height: `${n ? 14 + (n / hoch) * 86 : 5}%`, animationDelay: `${i * 14}ms` }} data-da={n > 0} title={`${new Date(Date.now() - (29 - i) * 86400_000).toLocaleDateString("de-DE", { day: "numeric", month: "long" })}: ${n}`} />)}
        </div>
      </section>
      <div className={s.karten}>
        {karten.map((k) => k.href ? <a key={k.name} href={k.href}><b>{k.zahl}</b><span>{k.name}</span></a> : <button key={k.name} type="button" onClick={() => geh(k.geh!)}><b>{k.zahl}</b><span>{k.name}</span></button>)}
      </div>
      {schlecht.length > 0 && <ul className={s.achtung}>{schlecht.map((t) => <li key={t.name}><b>{t.name}</b>{t.satz}</li>)}</ul>}
      {d.loeschen.length > 0 && (
        <>
          <h2>Löschanträge</h2>
          <ul className={s.liste}>
            {d.loeschen.map((r) => <li key={r.email}><div className={s.zeile}><Zeichen name={r.firma} /><span className={s.wer}><b>{r.firma}</b><em>{r.name}, {r.email}</em></span><span className={s.mitte}>Konto und Firma löschen bis {tag(r.frist)}</span><span className={s.marke} data-rot={r.tage <= 7}>{r.tage < 0 ? "Überfällig" : r.tage === 1 ? "Noch 1 Tag" : `Noch ${r.tage} Tage`}</span></div></li>)}
          </ul>
        </>
      )}
      <h2>Zuletzt dazugekommen</h2>
      <Konten liste={d.konten.slice(0, 6)} oeffnen={oeffnen} />
      {!schlecht.length && <p className={s.gut}><Haken />Anmeldung, Speicher, Mails und tägliche Aufgaben laufen.</p>}
    </>
  );
}
const Haken = () => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;

function Konten({ liste, oeffnen }: { liste: KontoZeile[]; oeffnen: (k: KontoZeile) => void }) {
  const [mehr, setMehr] = useState(60);
  if (!liste.length) return <p className={s.leer}>Kein Konto gefunden.</p>;
  return (
    <>
      <ul className={s.liste}>
        {liste.slice(0, mehr).map((k) => (
          <li key={k.email}><button type="button" className={s.zeile} onClick={() => oeffnen(k)}>
            <Zeichen name={k.name} /><span className={s.wer}><b>{k.name}</b><em>{k.email}</em></span>
            <span className={s.mitte}>{k.gesperrt ? "Gesperrt" : k.firma ? `${k.rolle}, ${k.firma}` : k.rolle}</span><time>{tag(k.seit)}</time>
          </button></li>
        ))}
      </ul>
      {liste.length > mehr && <button type="button" className={s.leise} onClick={() => setMehr(mehr + 100)}>Mehr zeigen</button>}
    </>
  );
}

function Mails({ liste, neu }: { liste: MailZeile[]; neu: () => Promise<void> }) {
  const [warten, setWarten] = useState(""), [fehler, setFehler] = useState("");
  if (!liste.length) return <p className={s.leer}>Keine Mail gefunden.</p>;
  return (
    <>
      {fehler && <p className={s.fehler} role="alert">{fehler}</p>}
      <ul className={s.liste}>
        {liste.map((m) => (
          <li key={m.id}><div className={s.zeile}>
            <span className={s.wer}><b>{m.betreff}</b><em>{m.an}</em></span>
            {m.nochmal ? <button type="button" className={s.leise} disabled={Boolean(warten)} onClick={async () => { setWarten(m.id); setFehler(""); const r = await tun({ tun: "mail", id: m.id }); if (!r.ok) setFehler(r.fehler); await neu(); setWarten(""); }}>{warten === m.id ? "Geht raus" : "Noch einmal senden"}</button>
              : <span className={s.mitte}>{m.stand === "failed" ? m.fehler || MAILSTAND.failed : m.stand === "sent" ? "Raus" : MAILSTAND.pending}</span>}
            <span className={s.marke} data-an={m.stand === "sent"} data-rot={m.stand === "failed"}>{m.stand === "sent" ? "Raus" : m.stand === "failed" ? "Nicht raus" : "Wartet"}</span>
            <time>{tag(m.at)}</time>
          </div></li>
        ))}
      </ul>
    </>
  );
}

type Frage = { titel: string; text: string; taste: string; body: Record<string, unknown> };
function Konto({ zeile, zu, raus, fragen }: { zeile: KontoZeile; zu: () => void; raus: () => void; fragen: (f: Frage) => void }) {
  const [d, setD] = useState<KontoDetail | null>(null), [fehler, setFehler] = useState("");
  useEffect(() => { void tun<KontoDetail>({ tun: "konto", email: zeile.email }).then((r) => (r.ok ? setD(r.d) : r.status === 401 ? raus() : setFehler(r.fehler))); }, [zeile.email, raus]);
  const k = d || zeile;
  const felder: [string, string | undefined][] = [["Rolle", k.rolle], ["Firma", d ? d.firmen.join(", ") || undefined : k.firma], ["Angemeldet am", tag(k.seit)], ["Angemeldet über", k.ueber], ["Zuletzt da", tag(k.zuletzt) || "Noch nie"], ["Kam von", k.herkunft], ["Gesperrt seit", k.gesperrt ? tag(k.gesperrt) : undefined]];
  return (
    <Blatt titel={k.name} zu={zu}>
      <a className={s.mail} href={`mailto:${k.email}`}>{k.email}</a>
      <dl className={s.felder}>{felder.filter(([, v]) => v).map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{v}</dd></div>)}</dl>
      {d && d.geraete.length > 0 && <div className={s.geraete}><h3>Geräte</h3>{d.geraete.map((g, i) => <p key={i}><b>{g.name}</b><span>{tag(g.zuletzt)}</span></p>)}</div>}
      <p className={s.hinweis}>Ein Passwort gibt es nicht zu sehen. Anmelden geht nur mit einem Code aus dem Postfach.</p>
      {fehler && <p className={s.fehler} role="alert">{fehler}</p>}
      {d && !d.selbst && (
        <div className={s.tasten}>
          <button type="button" className={s.leise} onClick={() => fragen({ titel: "Überall abmelden", taste: "Abmelden", text: `${k.name} ist danach auf allen Geräten abgemeldet und braucht einen neuen Code.`, body: { tun: "rauswurf", email: k.email } })}>Überall abmelden</button>
          {k.gesperrt
            ? <button type="button" className={s.leise} onClick={() => fragen({ titel: "Konto entsperren", taste: "Entsperren", text: `${k.name} kann sich danach wieder anmelden.`, body: { tun: "entsperrt", email: k.email } })}>Entsperren</button>
            : <button type="button" className={s.rot} onClick={() => fragen({ titel: "Konto sperren", taste: "Sperren", text: `${k.name} kommt sofort nirgends mehr hinein. Es wird nichts gelöscht, du kannst es jederzeit zurücknehmen.`, body: { tun: "sperre", email: k.email } })}>Konto sperren</button>}
        </div>
      )}
    </Blatt>
  );
}

function Blatt({ titel, zu, children }: { titel: string; zu: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const vorher = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && zu();
    window.addEventListener("keydown", k);
    return () => { window.removeEventListener("keydown", k); vorher?.focus?.(); };
  }, [zu]);
  return (
    <div className={s.grund} onPointerDown={(e) => e.target === e.currentTarget && zu()}>
      <div className={s.blatt} role="dialog" aria-modal aria-label={titel} tabIndex={-1} ref={ref}>
        <div className={s.blattkopf}><h2>{titel}</h2><button type="button" onClick={zu} aria-label="Schließen"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button></div>
        {children}
      </div>
    </div>
  );
}

/** Heikles: erst ohne Code versuchen, der Server fragt danach, wenn der letzte älter als fünf Minuten ist. */
function Bestaetigen({ titel, text, taste, body, danach, zu, raus }: Frage & { danach: (r: Response) => Promise<void> | void; zu: () => void; raus: () => void }) {
  const [code, setCode] = useState(""), [braucht, setBraucht] = useState(false), [warten, setWarten] = useState(false), [fehler, setFehler] = useState("");
  async function los(e: React.FormEvent) {
    e.preventDefault();
    if (warten) return;
    setWarten(true); setFehler("");
    const r = await fetch("/api/betreiber", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, ...(braucht ? { code } : {}) }) }).catch(() => null);
    setWarten(false);
    if (r?.ok) { await danach(r); return zu(); }
    if (r?.status === 428) return setBraucht(true);
    const d = await r?.json().catch(() => null);
    if (r?.status === 401 && d?.stand) return raus();
    setCode(""); setFehler(d?.error || "Gerade nicht erreichbar.");
  }
  return (
    <Blatt titel={titel} zu={zu}>
      <form className={s.frage} onSubmit={los}>
        <p>{text}</p>
        {braucht && <input className={s.code} inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={11} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code aus der App" aria-label="Code aus der App" />}
        {fehler && <p className={s.fehler} role="alert">{fehler}</p>}
        <button type="submit" className={s.haupt} disabled={warten || (braucht && code.trim().length < 6)}>{warten ? "Moment" : taste}</button>
      </form>
    </Blatt>
  );
}
