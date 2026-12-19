"use client";

import { useEffect, useRef, useState } from "react";
import Sheet from "./Sheet";
import { useT } from "@/lib/i18n/client";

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
  createdAt: string;
};

const KINDS = [["1", "wunsch"], ["2", "wischmop"], ["3", "sanduhr"]] as const;

export default function WishButton() {
  const { t: tr } = useT();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [wishes, setWishes] = useState<Wish[] | null>(null);
  const [tarif, setTarif] = useState<string>("free");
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
      })
      .catch(() => undefined);
    const t = window.setTimeout(() => field.current?.focus(), 380);
    return () => window.clearTimeout(t);
  }, [open]);

  async function send() {
    if (busy || text.trim().length < 6) return;
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/wishes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    }).catch(() => null);
    const d = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setMsg({ ok: false, t: d?.error || tr("wsh.fail") });
      return;
    }
    setText("");
    setWishes((w) => [d.wish, ...(w || [])]);
    setMsg({ ok: true, t: tr("wsh.ok") });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Wunsch an Stundello"
        title={tr("wsh.title")}
        className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink/[.06] text-soft transition hover:text-ink active:scale-90"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />
        </svg>
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} label={tr("wsh.title")}>
        <div className="wsh">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons3d/wunsch.png" alt="" aria-hidden className="wsh-ic" />
          <h2>{tr("wsh.title")}</h2>
          <p className="wsh-sub">{tr("wsh.sub")} {tarif === "free" ? tr("wsh.free") : tarif === "ultra" ? tr("wsh.ultra") : ""}</p>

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
                    <span><b>{w.shape?.titel || w.text}</b>{w.shape?.satz || new Date(w.createdAt).toLocaleDateString("de-DE", { day: "numeric", month: "long" })}</span>
                    <em className={`is-${w.status}`}>{tr(`wsh.${w.status}`)}</em>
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
