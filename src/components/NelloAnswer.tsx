"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { blocks, plainText, type Run } from "@/lib/ai/md";
import Iris from "./Iris";
import type { Show } from "@/lib/ai/show";
import { useFace } from "@/lib/admin-ring";
import { useT } from "@/lib/i18n/client";
import Avatar from "./Avatar";
import ObjectIcon from "./ObjectIcon";
import { Prio } from "./RoomsPanel";

/**
 * Nellos Antwort (Stefan, 26.12.2026, 22:32: „für KI-Antworten geile Sachen raus, um unser Nello auszubauen"): der Satz schreibt sich, darunter
 * steht eine Karte mit den echten Daten zum Antippen, zuletzt eine leise Leiste zum Kopieren, Vorlesen, Nochmalfragen und Melden.
 * Gleich wie `NelloCards.swift` auf dem iPhone und `NelloCards.kt` auf Android.
 */
export function openTask(id: string) {
  try { sessionStorage.setItem("schifta:open-task", id); } catch { /* Privatmodus */ }
  window.dispatchEvent(new CustomEvent("schifta:go", { detail: { tab: "home" } }));
  window.setTimeout(() => window.dispatchEvent(new Event("schifta:open-task")), 80);
}

function Face({ name, email }: { name: string; email: string }) {
  const url = useFace(email);
  return <Avatar name={name} email={email} avatarUrl={url} size={36} noMenu />;
}

export function NelloShow({ show }: { show: Show }) {
  const { t, locale } = useT();
  if (show.kind === "tasks") return (
    <ul className="ns">
      {show.items.map((x) => (
        <li key={x.id}>
          <button type="button" onClick={() => openTask(x.id)}>
            <ObjectIcon name={x.site || x.title} size={36} />
            <span className="ns-t"><b>{x.title}</b><small>{x.site && <span>{x.site}</span>}<span className={x.late ? "is-late" : ""}>{x.day}</span></small></span>
            {x.room && <Prio i={x.room.index} size={24} />}
            {x.total > 1 && <em>{x.done}/{x.total}</em>}
          </button>
        </li>
      ))}
      {show.more > 0 && <li className="ns-more">{t("av.more", { n: show.more })}</li>}
    </ul>
  );
  if (show.kind === "people") return (
    <ul className="ns">
      {show.items.map((x, i) => (
        <li key={i}><span className="ns-row"><Face name={x.name} email={x.email} /><span className="ns-t"><b>{x.name}</b>{x.text && <small><span>{x.text}</span></small>}</span><em>{x.value}</em></span></li>
      ))}
      {show.more > 0 && <li className="ns-more">{t("av.more", { n: show.more })}</li>}
    </ul>
  );
  if (show.kind === "shift") return (
    <div className="ns ns-shift">
      <span className="ns-row"><ObjectIcon name={show.site} size={44} /><span className="ns-t"><b>{show.site}</b><small><span>{show.day}</span></small></span></span>
      <strong>{show.time.replace("–", " – ")}</strong>
    </div>
  );
  // Der Monat als Punkte: je Tag eine Spalte, wie im Stundenzettel der App.
  const [y, m] = show.month.split("-").map(Number), days = new Date(y, m, 0).getDate(), hours = Array.from({ length: days }, (_, i) => show.days[`${show.month}-${String(i + 1).padStart(2, "0")}`] || 0);
  const top = Math.max(2, ...hours), step = [0.25, 0.5, 1, 2].find((s) => Math.ceil(top / s) <= 10) || 3;
  return (
    <div className="ns ns-dots" role="img" aria-label={new Date(y, m - 1, 1).toLocaleDateString(locale, { month: "long", year: "numeric" })}>
      {hours.map((h, d) => (
        <span key={d} title={h ? `${d + 1}.${m}.  ${h.toLocaleString(locale, { maximumFractionDigits: 1 })} h` : undefined}>
          {h ? Array.from({ length: Math.max(1, Math.round(h / step)) }, (_, r) => <i key={r} style={{ animationDelay: `${d * 12 + r * 45}ms` }} />) : <i className="is-0" />}
        </span>
      ))}
    </div>
  );
}

/** Wort für Wort, höchstens anderthalb Sekunden; der Platz steht von Anfang an fest, nichts springt. Fettdruck, Listen und kleine Tabellen sehen auch so aus (lib/ai/md.ts). */
export function Reveal({ text, live }: { text: string; live: boolean }) {
  const parts = useMemo(() => blocks(text), [text]);
  const total = useMemo(() => plainText(text).length, [text]);
  const [n, setN] = useState(live ? 0 : Infinity);
  useEffect(() => {
    if (!live || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setN(Infinity); return; }
    const frames = Math.max(8, Math.min(45, Math.round(6 + total * 0.33)));
    let f = 0;
    const id = window.setInterval(() => { f += 1; setN(f >= frames ? Infinity : Math.ceil((total * f) / frames)); if (f >= frames) window.clearInterval(id); }, 33);
    return () => window.clearInterval(id);
  }, [text, live, total]);
  let at = 0;
  const line = (rs: Run[]) => rs.map((r, i) => {
    const seen = Math.max(0, Math.min(r.text.length, n - at));
    at += r.text.length;
    const body = seen >= r.text.length ? r.text : <>{r.text.slice(0, seen)}<span className="nr-off">{r.text.slice(seen)}</span></>;
    if (r.href) return <a key={i} href={r.href} target="_blank" rel="noreferrer">{body}</a>;
    return r.bold ? <strong key={i}>{body}</strong> : r.code ? <code key={i}>{body}</code> : <Fragment key={i}>{body}</Fragment>;
  });
  return (
    <div className="nt">
      {parts.map((b, i) => {
        if (b.kind === "table") return (
          <div key={i} className="nt-tab"><table>
            <thead><tr>{b.head.map((c, k) => <th key={k}>{line(c)}</th>)}</tr></thead>
            <tbody>{b.rows.map((r, k) => <tr key={k}>{r.map((c, x) => <td key={x}>{line(c)}</td>)}</tr>)}</tbody>
          </table></div>
        );
        if (b.kind === "li") return <div key={i} role="listitem" className={`nl-li ${b.depth ? "is-in" : ""} ${n <= at ? "nr-off" : ""}`}><i aria-hidden={!b.mark}>{b.mark}</i><span>{line(b.runs)}</span></div>;
        return b.kind === "h" ? <h4 key={i}>{line(b.runs)}</h4> : <p key={i}>{line(b.runs)}</p>;
      })}
    </div>
  );
}

/** Wo Nello nachgesehen hat: die echten Schritte aus der Antwort, leise und aufklappbar. */
export function Looked({ steps }: { steps: string[] }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className="nq">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></svg>
        {t("av.looked")}
        <svg className="nq-v" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && <ul>{steps.map((s, i) => <li key={i}>{s}</li>)}</ul>}
    </div>
  );
}

/** So lange denkt Nello schon. Die ersten zwei Sekunden bleibt die Zahl weg, meist ist die Antwort schneller da. */
export function Thinking() {
  const { t } = useT();
  const [s, setS] = useState(0);
  useEffect(() => { const id = window.setInterval(() => setS((x) => x + 1), 1000); return () => window.clearInterval(id); }, []);
  return <p className="nw" role="status"><Iris size={30} state="thinking" /><span>{t("av.think")}</span>{s > 2 && <em>{s} s</em>}</p>;
}

const Svg = ({ d }: { d: string }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;

export function AnswerBar({ question, answer, onAgain }: { question: string; answer: string; onAgain?: () => void }) {
  const { t, locale } = useT();
  const [copied, setCopied] = useState(false);
  const [voice, setVoice] = useState(false);
  const [bad, setBad] = useState<"" | "ask" | "sent">("");
  const timer = useRef(0);
  useEffect(() => () => { window.clearTimeout(timer.current); window.speechSynthesis?.cancel(); }, []);
  const read = () => {
    if (voice) { window.speechSynthesis.cancel(); setVoice(false); return; }
    const u = new SpeechSynthesisUtterance(plainText(answer).replace(/•/g, " ").replace(/(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/g, "$1 bis $2"));
    u.lang = locale; u.onend = u.onerror = () => setVoice(false);
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); setVoice(true);
  };
  const report = (why: string) => {
    setBad("sent");
    void fetch("/api/ai/report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, answer, why }) }).catch(() => undefined);
  };
  return (
    <div className="nb">
      <div className="nb-k">
        <button type="button" aria-label={t("av.copy")} title={t("av.copy")} onClick={() => { void navigator.clipboard?.writeText(plainText(answer)).then(() => { setCopied(true); timer.current = window.setTimeout(() => setCopied(false), 1600); }).catch(() => undefined); }}>
          <Svg d={copied ? "M5 12.5l4.5 4.5L19 7.5" : "M9 9h9a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2zM5 15a2 2 0 0 1-1-2V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 1"} />
        </button>
        {typeof window !== "undefined" && "speechSynthesis" in window && (
          <button type="button" aria-pressed={voice} aria-label={t("av.read")} title={t("av.read")} onClick={read}>
            {voice ? <span className="nb-eq" aria-hidden><i /><i /><i /></span> : <Svg d="M11 5 6.5 9H3v6h3.5L11 19zM15.5 9a4.2 4.2 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />}
          </button>
        )}
        {onAgain && <button type="button" aria-label={t("av.again")} title={t("av.again")} onClick={onAgain}><Svg d="M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6" /></button>}
        <button type="button" aria-label={t("av.bad")} title={t("av.bad")} aria-expanded={bad === "ask"} onClick={() => setBad(bad === "ask" ? "" : "ask")} disabled={bad === "sent"}><Svg d="M7 14V4H4.5A1.5 1.5 0 0 0 3 5.500v7A1.5 1.5 0 0 0 4.5 14zM7 13l4 8a2.5 2.5 0 0 0 2.5-2.500V15H19a2 2 0 0 0 2-2.3l-1.2-7A2 2 0 0 0 17.8 4H7" /></button>
      </div>
      {bad === "ask" && <div className="nb-why"><b>{t("av.badQ")}</b><span>{(["wrong", "missed", "other"] as const).map((k) => <button key={k} type="button" onClick={() => report(t(`av.bad.${k}`))}>{t(`av.bad.${k}`)}</button>)}</span></div>}
      {bad === "sent" && <p className="nb-ok" role="status">{t("av.badOk")}</p>}
    </div>
  );
}
