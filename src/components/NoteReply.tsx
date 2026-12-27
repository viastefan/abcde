"use client";

import { useState } from "react";
import type { AppNotification, ChatEffect } from "@/lib/types";
import { useT } from "@/lib/i18n/client";
import Iris from "./Iris";

export const EFFECTS: ChatEffect[] = ["wumms", "laut", "sanft", "konfetti"];

/**
 * Antwort auf eine Meldung (Stefan, 26.12.2026, 22:52): der Empfänger steht schon fest (`replyTo` vom Server: wer es ausgelöst hat, bei
 * Chats das Gespräch). Gleich wie `NoteReplySheet` in der iPhone-App. Nach dem Senden wird Nellos Kugel zum Haken.
 */
export default function NoteReply({ note, onSent }: { note: AppNotification; onSent: () => void }) {
  const { t } = useT();
  const [text, setText] = useState("");
  const [effect, setEffect] = useState<ChatEffect | "">("");
  const [state, setState] = useState<"" | "busy" | "sent">("");
  const [err, setErr] = useState("");
  const quick = /^(assignment|plan\.release|cover)/.test(note.kind) ? ["nr.fits", "nr.cant"] : /^(shift\.done|task\.done|room\.done)/.test(note.kind) ? ["nr.great", "nr.well"] : ["nr.thanks", "nr.okay", "nr.soon"];

  async function send() {
    const body = text.trim();
    if (!body || state) return;
    setState("busy"); setErr("");
    const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ toEmail: note.replyTo, body, noteId: note.id, replyTo: note.kind === "chat.message" ? note.ref?.id : undefined, effect: effect || undefined }) }).catch(() => null);
    if (!res?.ok) { setErr((await res?.json().catch(() => null))?.error || t("chat.upFail")); setState(""); return; }
    setState("sent");
    onSent();
  }

  if (state === "sent") return <div className="nr nr-sent" role="status"><Iris size={72} state="complete" /><b>{t("nr.sent")}</b></div>;
  return (
    <form className="nr" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      {!text && <div className="nr-quick">{quick.map((k) => <button key={k} type="button" onClick={() => setText(t(k))}>{t(k)}</button>)}</div>}
      <div className="nr-field">
        <textarea rows={1} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} placeholder={t("chat.answer")} aria-label={t("chat.answer")} />
        <button type="submit" disabled={!text.trim() || state === "busy"} aria-label={t("nr.send")}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 19V5M6 11l6-6 6 6" /></svg>
        </button>
      </div>
      {text.trim() && (
        <div className="nr-fx" role="group" aria-label={t("nr.effect")}>
          <span>{t("nr.effect")}</span>
          {EFFECTS.map((e) => <button key={e} type="button" aria-pressed={effect === e} onClick={() => setEffect(effect === e ? "" : e)}>{t(`nr.${e}`)}</button>)}
        </div>
      )}
      {err && <p className="nr-err">{err}</p>}
    </form>
  );
}

/** Schon gesehen? Merkt sich die letzten 300 Nachrichten in diesem Browser. */
export function effectFresh(id: string): boolean {
  try {
    const list: string[] = JSON.parse(localStorage.getItem("schifta-effekte") || "[]");
    if (list.includes(id)) return false;
    localStorage.setItem("schifta-effekte", JSON.stringify([...list, id].slice(-300)));
    return true;
  } catch { return false; }
}

/** Konfetti in den Farben der App, fällt einmal über das Gespräch. */
export function Confetti() {
  return (
    <div className="fx-rain" aria-hidden>
      {Array.from({ length: 70 }, (_, i) => {
        const r = (n: number) => ((Math.sin(i * 91.7 + n * 47.3) + 1) * 5000) % 1;
        return <i key={i} data-t={i % 4} style={{ left: `${r(1) * 100}%`, animationDelay: `${r(2) * 0.7}s`, animationDuration: `${1.7 + r(3) * 1.4}s`, width: 7 + r(4) * 6 }} />;
      })}
    </div>
  );
}
