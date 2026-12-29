"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { CREATE_MENU_EVENT } from "./CreateMenuSheet";
import Sheet from "./Sheet";

/**
 * Problem-Pop-up (Stefan, 26.12.2026, 18:56): Startet eine Schicht nicht oder klemmt etwas, geht es von selbst auf. Eine Nachricht
 * an uns oder eine Frage an Nello, mehr nicht. Schütteln öffnet es ebenso, wo der Browser Bewegung ohne Nachfrage meldet;
 * auf dem iPhone und in Android macht das die App selbst. Gleich gebaut: ProblemSheet.swift, ProblemSheet.kt.
 */
export const PROBLEM_EVENT = "schifta:problem";
/** `antwort`: jemand antwortet auf eine persönliche Nachricht von uns (Hinweis team.reply). Gleicher Weg, ohne Problem-Worte. */
export type Problem = { error?: string; where?: string; retry?: () => void; antwort?: boolean };
export const meldeProblem = (p: Problem = {}) => window.dispatchEvent(new CustomEvent<Problem>(PROBLEM_EVENT, { detail: p }));

export default function ProblemHost({ embed = false }: { embed?: boolean }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [p, setP] = useState<Problem>({});
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const isOpen = useRef(false);
  isOpen.current = open;

  useEffect(() => {
    const on = (e: Event) => {
      if (isOpen.current) return;
      setP((e as CustomEvent<Problem>).detail || {}); setText(""); setDone(false); setErr(""); setOpen(true);
    };
    window.addEventListener(PROBLEM_EVENT, on);
    return () => window.removeEventListener(PROBLEM_EVENT, on);
  }, []);

  useEffect(() => {
    // iPhone im Browser: ohne Erlaubnis kommen hier keine Werte an, gefragt wird bewusst nicht.
    if (embed || !window.matchMedia("(pointer: coarse)").matches) return;
    let hits: number[] = [];
    const on = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a || Math.hypot(a.x || 0, a.y || 0, a.z || 0) < 26) return;
      const now = Date.now();
      if (hits.length && now - hits[hits.length - 1] < 90) return;
      hits = [...hits.filter((x) => now - x < 1100), now];
      if (hits.length < 4) return;
      hits = [];
      const f = document.activeElement;
      if (!(f instanceof HTMLInputElement || f instanceof HTMLTextAreaElement)) meldeProblem();
    };
    window.addEventListener("devicemotion", on);
    return () => window.removeEventListener("devicemotion", on);
  }, [embed]);

  const said = text.trim();
  const ready = Boolean(p.error) || said.length >= (p.antwort ? 1 : 6);

  async function send() {
    if (busy || !ready) return;
    setBusy(true); setErr("");
    const r = await fetch("/api/problems", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: said, antwort: p.antwort, error: p.error, where: p.where || document.title, app: `Web ${process.env.NEXT_PUBLIC_BUILD_ID || ""}`.trim(), device: navigator.userAgent }),
    }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setBusy(false);
    if (r?.ok) setDone(true); else setErr(d?.error || t("pb.fail"));
  }
  function nello() {
    const q = [said || t(p.error ? "pb.q" : "pb.q0"), p.error ? `${t("pb.msg")} ${p.error}` : ""].filter(Boolean).join(" ");
    setOpen(false);
    window.setTimeout(() => window.dispatchEvent(new CustomEvent(CREATE_MENU_EVENT, { detail: `ask:${q}` })), 260);
  }

  return (
    <Sheet open={open} onClose={() => setOpen(false)} label={t("pb.title")}>
      {done ? (
        <div className="prob is-done">
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4.5 12.8l4.8 4.7L19.5 7" /></svg>
          <h2>{t("pb.ok")}</h2>
          <p>{t("pb.okSub")}</p>
          <div className="prob-foot"><button type="button" data-main onClick={() => setOpen(false)}>{t("pb.close")}</button></div>
        </div>
      ) : (
        <div className="prob">
          <h2>{t(p.antwort ? "chat.answer" : p.error ? "pb.titleErr" : "pb.title")}</h2>
          {p.error && (
            <div className="prob-err" role="alert">
              <span>{p.error}</span>
              {p.retry && <button type="button" onClick={() => { setOpen(false); p.retry?.(); }}>{t("pb.retry")}</button>}
            </div>
          )}
          <textarea rows={4} maxLength={1500} value={text} onChange={(e) => setText(e.target.value)} placeholder={p.antwort ? undefined : t(p.error ? "pb.phErr" : "pb.ph")} aria-label={t(p.antwort ? "chat.answer" : "pb.title")} />
          {err && <p className="prob-err" role="alert"><span>{err}</span></p>}
          {!p.antwort && <p className="prob-note">{t("pb.note")}</p>}
          <div className="prob-foot">
            {!p.antwort && <button type="button" onClick={nello}>{t("pb.nello")}</button>}
            <button type="button" data-main disabled={busy || !ready} onClick={() => void send()}>{t(busy ? "wsh.busy" : "pb.send")}</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
