"use client";

/**
 * Archiv ohne Anmeldung öffnen. Drei Wege: Code an die hinterlegte E-Mail (zeigt auch die Nachweise), der Abrufcode der
 * Karte (tippen oder QR scannen, dann steht beides hinter der Raute) und der einmalige Code vom Support.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { KONTAKT_MAIL } from "@/lib/kontakt";
import s from "./archiv.module.css";

type Nachweis = { id: string; art: string; titel: string; datum: string; von: string; firma: string; monat?: string };
type Data = { number: string; name: string; company: string; months: { month: string; count: number; ms: number }[]; nachweise?: Nachweis[]; verlangt?: { name: string; da: boolean }[] };
type Key = { number: string; code: string } | { ticket: string };
type Step = "number" | "mail" | "card" | "support";

const nr = (v: string) => v.replace(/\D/g, "").slice(0, 9).replace(/(\d{3})(?=\d)/g, "$1 ");
const cd = (v: string, max = 16) => v.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, max).replace(/(.{4})(?=.)/g, "$1-");
const last = (m: string) => { const [y, k] = m.split("-").map(Number); return `${m}-${String(new Date(y, k, 0).getDate()).padStart(2, "0")}`; };

class Fail extends Error { constructor(public reason: string) { super(reason); } }

export default function ArchivOeffnen() {
  const { t, locale } = useT();
  const [step, setStep] = useState<Step>("number");
  const [number, setNumber] = useState("");
  const [code, setCode] = useState("");
  const [key, setKey] = useState<Key | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const once = useRef(false);

  const call = useCallback(async (body: Record<string, string>) => {
    const r = await fetch("/api/archiv/offen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    if (!r?.ok) throw new Fail((await r?.json().catch(() => null))?.reason || "offline");
    return r;
  }, []);

  /** Ein Schritt mit Ladezustand; Fehler werden zu einem Text in der gewählten Sprache. */
  const run = useCallback(async (id: string, job: () => Promise<void>) => {
    setBusy(id); setErr("");
    try { await job(); } catch (e) {
      const reason = e instanceof Fail ? e.reason : "offline";
      setErr(reason);
      if (reason === "session") { setData(null); setKey(null); setCode(""); setStep("number"); }
    }
    setBusy("");
  }, []);

  const open = useCallback(async (k: Key) => {
    setData(await (await call(k)).json());
    setKey(k);
  }, [call]);

  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const [n, c] = window.location.hash.slice(1).split(".");
    if (!n || !c) return;
    setNumber(nr(n)); setCode(cd(c)); setStep("card");
    // Der Code soll nicht in der Adresszeile und im Verlauf stehen bleiben.
    window.history.replaceState(null, "", "/archiv");
    void run("open", () => open({ number: n, code: c }));
  }, [open, run]);

  const go = (next: Step) => { setStep(next); setCode(""); setErr(""); };
  const sendCode = () => run("send", async () => { await call({ action: "code", number }); setCode(""); setStep("mail"); });
  const check = () => run("open", async () => {
    const { ticket } = await (await call({ action: "pruefen", number, code })).json();
    await open({ ticket });
  });

  const load = (id: string, more: Record<string, string>, file: string) => run(id, async () => {
    if (!key) return;
    const url = URL.createObjectURL(await (await call({ ...key, ...more })).blob());
    const a = document.createElement("a"); a.href = url; a.download = file; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 20_000);
  });

  const hours = (ms: number) => { const m = Math.round(ms / 60000); return m >= 60 ? `${t("site.archiv.std", { n: Math.floor(m / 60) })}${m % 60 ? ` ${t("site.archiv.min", { n: m % 60 })}` : ""}` : t("site.archiv.min", { n: m }); };
  const monthName = (m: string, year = false) => new Date(`${m}-15T12:00:00`).toLocaleDateString(locale, { month: "long", ...(year ? { year: "numeric" } : {}) });
  const day = (v: string) => new Date(v.length === 10 ? `${v}T12:00:00` : v).toLocaleDateString(locale, { day: "2-digit", month: "2-digit", year: "numeric" });
  /** Selbst benannte Titel bleiben, erzeugte werden übersetzt. */
  const title = (n: Nachweis) => {
    if (n.monat) return t("site.archiv.n.zettel", { monat: monthName(n.monat, true) });
    const kind = n.id.split(".")[0];
    return kind === "j" ? t("site.archiv.n.einladung") : kind === "e" ? t("site.archiv.n.vertrag") : kind === "c" ? t("site.archiv.n.aenderung") : n.titel;
  };

  const error = err && <p className={s.err} role="alert">{t(`site.archiv.err.${err}`)}</p>;
  const numberField = (
    <label><span>{t("site.archiv.nummer")}</span><input inputMode="numeric" autoComplete="off" placeholder="000 000 000" value={number} onChange={(e) => setNumber(nr(e.target.value))} /></label>
  );
  const head = (text: string) => (
    <div className={s.head}>
      <button type="button" className={s.backBtn} aria-label={t("site.archiv.zurueck")} onClick={() => go("number")}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden><path d="M14.5 5 8 12l6.5 7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      <h1>{text}</h1>
    </div>
  );

  const years = data ? [...new Set(data.months.map((m) => m.month.slice(0, 4)))] : [];
  return (
    <main className={s.page}>
      <a className={s.brand} href="/">Stundello</a>
      {!data ? (
        <form
          className={s.card}
          onSubmit={(e) => {
            e.preventDefault();
            if (step === "number") void sendCode();
            else if (step === "card") void run("open", () => open({ number, code }));
            else void check();
          }}
        >
          {step === "number" && (
            <>
              <h1>{t("site.archiv.titel")}</h1>
              <p>{t("site.archiv.intro")}</p>
              {numberField}
              {error}
              <button type="submit" disabled={busy !== "" || number.length < 11}>{busy ? t("site.archiv.sendet") : t("site.archiv.senden")}</button>
              <button type="button" className={s.soft} onClick={() => go("card")}>{t("site.archiv.mitKarte")}</button>
              <button type="button" className={s.link} onClick={() => go("support")}>{t("site.archiv.keineMail")}</button>
            </>
          )}
          {step === "mail" && (
            <>
              {head(t("site.archiv.codeTitel"))}
              <p>{t("site.archiv.codeText")}</p>
              <label><span>{t("site.archiv.code")}</span><input inputMode="numeric" autoComplete="one-time-code" placeholder="000000" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
              {error}
              <button type="submit" disabled={busy !== "" || code.length < 6}>{busy === "open" ? t("site.archiv.oeffnet") : t("site.archiv.oeffnen")}</button>
              <button type="button" className={s.link} disabled={busy !== ""} onClick={() => void sendCode()}>{t("site.archiv.neu")}</button>
            </>
          )}
          {step === "card" && (
            <>
              {head(t("site.archiv.karteTitel"))}
              <p>{t("site.archiv.karteText")}</p>
              {numberField}
              <label><span>{t("site.archiv.abrufcode")}</span><input autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX-XXXX-XXXX" value={code} onChange={(e) => setCode(cd(e.target.value))} /></label>
              {error}
              <button type="submit" disabled={busy !== "" || number.length < 11 || code.length < 19}>{busy ? t("site.archiv.oeffnet") : t("site.archiv.oeffnen")}</button>
            </>
          )}
          {step === "support" && (
            <>
              {head(t("site.archiv.supportTitel"))}
              <p>{t("site.archiv.supportText")}</p>
              <a className={s.soft} href={`mailto:${KONTAKT_MAIL}`}>{t("site.archiv.supportMail")}</a>
              {numberField}
              <label><span>{t("site.archiv.supportCode")}</span><input autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX-XXXX" value={code} onChange={(e) => setCode(cd(e.target.value, 12))} /></label>
              {error}
              <button type="submit" disabled={busy !== "" || number.length < 11 || code.length < 14}>{busy ? t("site.archiv.oeffnet") : t("site.archiv.oeffnen")}</button>
            </>
          )}
        </form>
      ) : (
        <section className={s.open}>
          <header>
            <h1>{data.name || t("site.archiv.titel")}</h1>
            <p>{[data.company, t("site.archiv.konto", { nummer: data.number })].filter(Boolean).join(", ")}</p>
          </header>
          <div className={s.quick}>
            <button type="button" disabled={busy !== ""} onClick={() => void load("all", { kind: "all" }, "stundello-alles.pdf")}><b>{busy === "all" ? t("site.archiv.erstellt") : t("site.archiv.alles")}</b><span>{t("site.archiv.allesText")}</span></button>
            <button type="button" disabled={busy !== ""} onClick={() => void load("protocol", { kind: "protocol" }, "stundello-protokoll.pdf")}><b>{busy === "protocol" ? t("site.archiv.erstellt") : t("site.archiv.protokoll")}</b><span>{t("site.archiv.protokollText")}</span></button>
          </div>
          {error}
          {data.verlangt && data.verlangt.length > 0 && (
            <div className={s.year}>
              <h2>{t("site.archiv.verlangt")}</h2>
              <ul>
                {data.verlangt.map((v) => (
                  <li key={v.name} className={s.row}><span><b>{v.name}</b></span><em className={v.da ? undefined : s.fehlt}>{v.da ? t("site.archiv.da") : t("site.archiv.fehlt")}</em></li>
                ))}
              </ul>
            </div>
          )}
          {data.nachweise ? (
            <div className={s.year}>
              <h2>{t("site.archiv.nachweise")}</h2>
              {data.nachweise.length ? (
                <ul>
                  {data.nachweise.map((n) => (
                    <li key={n.id}>
                      <button type="button" disabled={busy !== ""} onClick={() => void load(n.id, { nachweis: n.id }, "nachweis.pdf")}>
                        <span><b>{title(n)}</b><i>{[day(n.datum), n.von, n.firma !== n.von ? n.firma : ""].filter(Boolean).join(", ")}</i></span>
                        <em>{busy === n.id ? t("site.archiv.laedt") : "PDF"}</em>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <p className={s.none}>{t("site.archiv.keineNachweise")}</p>}
            </div>
          ) : (
            <button type="button" className={s.soft} onClick={() => { setData(null); setKey(null); go("number"); }}>{t("site.archiv.nachweiseZeigen")}</button>
          )}
          {years.map((y) => (
            <div key={y} className={s.year}>
              <h2>{y}</h2>
              <ul>
                {data.months.filter((m) => m.month.startsWith(y)).map((m) => (
                  <li key={m.month}>
                    <button type="button" disabled={busy !== ""} onClick={() => void load(m.month, { kind: "times", from: `${m.month}-01`, to: last(m.month) }, `stundenzettel-${m.month}.pdf`)}>
                      <span><b>{monthName(m.month)}</b><i>{m.count === 1 ? t("site.archiv.schicht") : t("site.archiv.schichten", { n: m.count })}, {hours(m.ms)}</i></span>
                      <em>{busy === m.month ? t("site.archiv.laedt") : "PDF"}</em>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {!data.months.length && <p className={s.none}>{t("site.archiv.keineSchichten")}</p>}
          <p className={s.none}>{t("site.archiv.frisch")}</p>
        </section>
      )}
    </main>
  );
}
