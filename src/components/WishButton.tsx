"use client";

import { useEffect, useRef, useState } from "react";
import Sheet from "./Sheet";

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

const STATUS: Record<Wish["status"], { t: string; cls: string }> = {
  eingegangen: { t: "Eingegangen", cls: "bg-paper text-soft" },
  in_arbeit: { t: "In Arbeit", cls: "bg-ink text-paper" },
  live: { t: "Live", cls: "wish-live text-white" },
  abgelehnt: { t: "Nicht geplant", cls: "bg-paper text-soft" },
};

export default function WishButton() {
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
      setMsg({ ok: false, t: d?.error || "Gerade nicht gesendet. Bitte gleich noch einmal." });
      return;
    }
    setText("");
    setWishes((w) => [d.wish, ...(w || [])]);
    setMsg({ ok: true, t: "Danke, dein Wunsch ist bei uns. Hier siehst du, wo er steht." });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Wunsch an Schifta"
        title="Fehlt dir etwas? Wunsch an Schifta"
        className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink/[.06] text-soft transition hover:text-ink active:scale-90"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />
        </svg>
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} label="Wunsch an Schifta">
        <div className="pb-4">
          {/* Stefan, 13.12.2026: Frage als weiße Überschrift oben, darunter
              ein großes ruhiges Feld; der Senden-Button kommt erst, wenn
              etwas dasteht. */}
          <h2 className="wsh-h2 pr-12">Fehlt dir etwas?</h2>
          <p className="wsh-sub">
            Schreib es auf, wir bauen es ein.
            {tarif === "free" ? " Umgesetzt wird in Plus und Ultra." : tarif === "ultra" ? " Ultra kommt zuerst dran." : ""}
          </p>
          <div className={`wsh-box ${text.trim() ? "has-text" : ""}`}>
            <textarea
              ref={field}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send();
              }}
              rows={3}
              maxLength={1500}
              placeholder="Zum Beispiel: Urlaub per Foto vom Antrag einreichen."
              className="wsh-ta"
            />
            <div className="wsh-foot" aria-hidden={!text.trim()}>
              <span className="wsh-count">{text.trim().length < 6 ? "Noch ein paar Worte" : `${text.length} / 1500`}</span>
              <button
                type="button"
                onClick={() => void send()}
                disabled={busy || text.trim().length < 6}
                tabIndex={text.trim() ? 0 : -1}
                className="wsh-send"
              >
                {busy ? "Sendet …" : "Senden"}
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
                </svg>
              </button>
            </div>
          </div>
          {msg && (
            <p className={`mt-3 rounded-[16px] px-4 py-3 text-[15px] font-semibold ${msg.ok ? "bg-live/15 text-live" : "bg-danger/10 text-danger"}`}>{msg.t}</p>
          )}

          {wishes && wishes.length > 0 && (
            <ul className="mt-6 space-y-2.5">
              {wishes.map((w) => (
                <li key={w.id} className="rounded-[20px] bg-fill px-4 py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 flex-1 text-[16px] font-bold leading-snug">{w.shape?.titel || w.text}</p>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[14px] font-bold ${STATUS[w.status].cls}`}>{STATUS[w.status].t}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[14px] font-semibold text-soft">
                    {w.shape?.satz || new Date(w.createdAt).toLocaleDateString("de-DE", { day: "numeric", month: "long" })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Sheet>
    </>
  );
}
