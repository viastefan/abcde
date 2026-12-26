"use client";

import { useEffect, useRef, useState } from "react";
import Sheet from "./Sheet";
import { useT } from "@/lib/i18n/client";
import { GARANTIE_EUR, euro } from "@/lib/tarif";

/**
 * Live-Anpassung in der App (Stefan, 13.12.2026): eine kleine, ruhige
 * Taste neben der Rollen-Pille. Sie öffnet ein Feld — Wunsch rein,
 * senden, fertig. Darunter steht, wo die eigenen Wünsche gerade sind.
 */

type Wish = {
  id: string;
  text: string;
  shape?: { titel: string; satz: string } | null;
  status: "eingegangen" | "in_arbeit" | "live" | "abgelehnt";
  schritt?: "angenommen" | "gesammelt" | "frage" | "gibt_es" | "pruefung";
  antwort?: string;
  hilfe?: string;
  createdAt: string;
};

const KINDS = [["1", "wunsch"], ["2", "wischmop"], ["3", "sanduhr"]] as const;

/** `reihe`: als ganze Zeile mit Text (Seitenleiste am Rechner), sonst nur das Zeichen. */
export default function WishButton({ reihe = false }: { reihe?: boolean }) {
  const { t: tr, locale } = useT();
  const [open, setOpen] = useState(false);
  const [wunsch, setText] = useState("");
  const text = wunsch;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [wishes, setWishes] = useState<Wish[] | null>(null);
  const [tarif, setTarif] = useState<string>("free");
  const [gar, setGar] = useState<{ bis: string | null; inhaber: boolean } | null>(null);
  const [reply, setReply] = useState<Record<string, string>>({});
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    setMsg(null);
    fetch("/api/wishes", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setWishes(d.wishes || []);
        setTarif(d.tarif || "free");
        setGar({ bis: d.garantie || null, inhaber: Boolean(d.inhaber) });
      })
      .catch(() => undefined);
    const t = window.setTimeout(() => field.current?.focus(), 380);
    return () => window.clearTimeout(t);
  }, [open]);

  async function dazu() {
    setBusy(true);
    const d = await fetch("/api/billing/garantie", { method: "POST" }).then((r) => r.json()).catch(() => null);
    if (d?.url) return window.location.assign(d.url);
    setBusy(false);
    setMsg({ ok: Boolean(d?.ok), t: d?.ok ? tr("gar.neu") : d?.error || tr("wsh.fail") });
    if (d?.ok) fetch("/api/wishes", { cache: "no-store" }).then((r) => r.json()).then((x) => setGar({ bis: x.garantie || null, inhaber: Boolean(x.inhaber) })).catch(() => undefined);
  }

  async function send(id?: string) {
    const text = id ? (reply[id] || "") : wunsch;
    if (busy || text.trim().length < 6) return;
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/wishes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(id ? { id, text } : { text }),
    }).catch(() => null);
    const d = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setMsg({ ok: false, t: d?.error || tr("wsh.fail") });
      return;
    }
    if (id) {
      setReply((r) => ({ ...r, [id]: "" }));
      setWishes((w) => (w || []).map((x) => (x.id === id ? d.wish : x)));
      return;
    }
    setText("");
    setWishes((w) => [d.wish, ...(w || [])]);
    setMsg({ ok: true, t: ["angenommen", "gesammelt", "pruefung"].includes(d.wish?.schritt) ? tr(`wsh.a.${d.wish.schritt}`) : d.wish?.antwort || tr("wsh.ok") });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Wunsch an Stundello"
        title={tr("wsh.title")}
        className={reihe ? "wsh-reihe" : "grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink/[.06] text-soft transition hover:text-ink active:scale-90"}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />
        </svg>
        {reihe && <span>{tr("wsh.reihe")}</span>}
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} label={tr("wsh.title")}>
        <div className="wsh">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons3d/wunsch.png" alt="" aria-hidden className="wsh-ic" />
          <h2>{tr("wsh.title")}</h2>
          <p className="wsh-sub">{tr("wsh.sub")} {tarif === "free" ? tr("wsh.free") : tarif === "ultra" ? tr("wsh.ultra") : ""}</p>

          {gar && (gar.bis || (gar.inhaber && tarif !== "free")) && (
            <div className={`wsh-gar${gar.bis ? " ist-an" : ""}`}>
              <span><b>{tr("gar.titel")}</b>{gar.bis ? tr("gar.aktiv", { d: new Date(gar.bis).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }) }) : tr("gar.werb", { p: euro(GARANTIE_EUR) })} <a href="/garantie" target="_blank" rel="noopener">{tr("gar.rahmen")}</a></span>
              {!gar.bis && <button type="button" disabled={busy} onClick={() => void dazu()}>{tr("gar.dazu")}</button>}
            </div>
          )}

          <div className="wsh-kinds">
            {KINDS.map(([n, icon]) => {
              const lead = tr(`wsh.p${n}`);
              const on = text.startsWith(lead);
              return (
                <button key={n} type="button" aria-pressed={on} onClick={() => {
                  const rest = KINDS.reduce((v, [m]) => (v.startsWith(tr(`wsh.p${m}`)) ? v.slice(tr(`wsh.p${m}`).length) : v), text);
                  setText(on ? rest : lead + rest);
                  field.current?.focus();
                }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/icons3d/${icon}.png`} alt="" aria-hidden />
                  {tr(`wsh.k${n}`)}
                </button>
              );
            })}
          </div>

          <textarea
            ref={field}
            className="wsh-field"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send();
            }}
            rows={4}
            maxLength={1500}
            placeholder={tr("wsh.ph")}
            aria-label={tr("wsh.title")}
          />
          <button type="button" className="wsh-go" onClick={() => void send()} disabled={busy || text.trim().length < 6}>
            {busy ? tr("wsh.busy") : tr("wsh.send")}
          </button>
          {msg && <p className={`wsh-msg ${msg.ok ? "is-ok" : ""}`} role="status">{msg.t}</p>}

          {wishes && wishes.length > 0 && (
            <section className="wsh-mine">
              <h3>{tr("wsh.mine")}</h3>
              <ul>
                {wishes.map((w) => (
                  <li key={w.id}>
                    <span>
                      <b>{w.shape?.titel || w.text}</b>
                      {w.antwort || (w.status === "eingegangen" && w.schritt && ["angenommen", "gesammelt", "pruefung"].includes(w.schritt) ? tr(`wsh.a.${w.schritt}`) : w.shape?.satz || new Date(w.createdAt).toLocaleDateString("de-DE", { day: "numeric", month: "long" }))}
                      {w.hilfe && <a href={`/docs/${w.hilfe}`} target="_blank" rel="noopener">{tr("wsh.hilfe")}</a>}
                      {w.schritt === "frage" && w.status === "eingegangen" && (
                        <span className="wsh-re">
                          <input value={reply[w.id] || ""} onChange={(e) => setReply((r) => ({ ...r, [w.id]: e.target.value }))} placeholder={tr("wsh.antwort")} aria-label={tr("wsh.antwort")} maxLength={600} />
                          <button type="button" disabled={busy || (reply[w.id] || "").trim().length < 6} onClick={() => void send(w.id)}>{tr("wsh.antworten")}</button>
                        </span>
                      )}
                    </span>
                    <em className={`is-${w.status === "eingegangen" && w.schritt === "angenommen" ? "in_arbeit" : w.status}`}>{tr(w.status === "eingegangen" && w.schritt ? `wsh.s.${w.schritt}` : `wsh.${w.status}`)}</em>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </Sheet>
    </>
  );
}
