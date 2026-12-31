"use client";

import { useT } from "@/lib/i18n/client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ChatMessage } from "@/lib/types";
import { Confetti, effectFresh } from "./NoteReply";
import TeamSwarm from "./TeamSwarm";
import Avatar from "./Avatar";
import { DraftTray, MAX_FILE, MessageFiles, mmss, prepare, uploadFile } from "./ChatFiles";
import { canRecord, useVoice } from "./VoiceRecorder";
import ObjectIcon from "./ObjectIcon";
import { ChatRules, ReportSheet, safetyPost } from "./ChatSafety";

/**
 * Verlauf mit einer Person (13.12.2026, Stefan: „Wo kann ich schreiben?
 * Alles ausarbeiten"). Der Chat hat jetzt sein EIGENES Feld unten — es
 * sitzt über der Tastatur (visualViewport), wächst mit dem Text, sendet
 * sofort sichtbar (die Nachricht steht gleich im Verlauf, bei Fehler mit
 * „Erneut senden"). Verlauf nach Tagen, Blasen derselben Person
 * zusammengefasst, „Gelesen" nur unter der letzten eigenen Nachricht.
 * Leer: Schnellantworten zum Antippen.
 */

type Person = { name: string; email: string; role: string; avatarUrl?: string; site?: string; members?: { name: string; email: string; avatarUrl?: string }[] };
type Pending = { tempId: string; body: string; createdAt: string; failed?: boolean };

const QUICK = ["chat.quick1", "chat.quick2", "chat.quick3", "chat.quick4"];
type TFn = (key: string, vars?: Record<string, string | number>) => string;

function dayLabel(iso: string, t: TFn, locale: string): string {
  const d = new Date(iso);
  const now = new Date();
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return t("common.today");
  if (d.toDateString() === y.toDateString()) return t("common.yesterday");
  return d.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
}

/** Kurztext für das Zitat: Text, sonst was angehängt ist. */
function quoteText(m: { body: string; files?: { name: string; type: string }[]; place?: unknown }, t: TFn): string {
  if (m.body) return m.body.length > 140 ? `${m.body.slice(0, 140)}…` : m.body;
  if (m.place) return t("chat.place");
  const f = m.files?.[0];
  if (!f) return "";
  return f.type.startsWith("audio/") ? t("chat.voiceMsg") : f.name;
}

function ReplyGlyph() {
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9.5 6 4 11.5 9.5 17" /><path d="M4 11.5h9.5a6.5 6.5 0 0 1 6.5 6.5v1" /></svg>;
}

function clock(iso: string, locale: string): string {
  return new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false });
}

export default function ChatThread({
  partner,
  myEmail,
  messages,
  onSent,
  pane = false,
  rules = true,
  blocked = false,
}: {
  /** Chat-Regeln bestätigt; vorher steht statt des Felds die Karte. */
  rules?: boolean;
  blocked?: boolean;
  /** Desktop: eigene Spalte, der Verlauf rollt in sich, das Feld steht fest darunter. */
  pane?: boolean;
  partner: Person;
  myEmail: string;
  messages: ChatMessage[];
  onSent: () => Promise<void>;
}) {
  const { t, locale } = useT();
  const [text, setText] = useState("");
  const [report, setReport] = useState<{ with: string; messageId: string; email: string; name: string; text: string } | null>(null);
  const [menu, setMenu] = useState("");
  const [askBlock, setAskBlock] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]);
  const [kb, setKb] = useState(0);
  // iOS blendet über der Tastatur die Leiste „^ v ✓" ein, die in der
  // sichtbaren Fläche nicht mitgezählt wird — das Feld muss darüber sitzen.
  const [ios, setIos] = useState(false);
  useEffect(() => {
    setIos(/iPhone|iPad|iPod/i.test(navigator.userAgent));
  }, []);
  const [box, setBox] = useState<{ left: number; width: number } | null>(null);
  const [barH, setBarH] = useState(76);
  const sectionRef = useRef<HTMLElement | null>(null);
  const barRef = useRef<HTMLFormElement | null>(null);
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const room = partner.role === "room";
  const faceOf = (email: string) => partner.members?.find((m) => m.email === email);
  const first = partner.name.split(" ")[0];

  // Feld über der Tastatur halten.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const on = () => setKb(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    on();
    vv.addEventListener("resize", on);
    vv.addEventListener("scroll", on);
    return () => {
      vv.removeEventListener("resize", on);
      vv.removeEventListener("scroll", on);
    };
  }, []);

  // Feld genau so breit wie die Inhaltsspalte (Desktop mit Seitenleiste).
  useLayoutEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setBox({ left: r.left, width: r.width });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBarH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Textfeld wächst mit (bis 140 px).
  useLayoutEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "0px";
    ta.style.height = `${Math.min(140, ta.scrollHeight)}px`;
  }, [text]);

  // Angekommene Nachrichten ersetzen die vorläufigen.
  useEffect(() => {
    setPending((list) => list.filter((p) => p.failed || !messages.some((m) => m.fromEmail === myEmail && m.body === p.body)));
  }, [messages, myEmail]);

  const total = messages.length + pending.length;
  useEffect(() => {
    if (pane) {
      const el = listRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    } else endRef.current?.scrollIntoView({ behavior: total > 0 && kb === 0 ? "smooth" : "auto", block: "end" });
  }, [total, kb, pane]);

  const pickRef = useRef<HTMLInputElement | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [upBusy, setUpBusy] = useState(false);
  const [upErr, setUpErr] = useState("");
  /** Antwort auf eine einzelne Nachricht: steht als Zitat über dem Feld, bis gesendet oder verworfen. */
  const [reply, setReply] = useState<{ id: string; name: string; text: string } | null>(null);
  const [flash, setFlash] = useState("");
  const [micOk, setMicOk] = useState(false);
  useEffect(() => setMicOk(canRecord()), []);

  function take(list: FileList | File[] | null) {
    const all = Array.from(list || []);
    const ok = all.filter((f) => f.size <= MAX_FILE);
    setUpErr(ok.length < all.length ? t("chat.tooBig") : "");
    setFiles((cur) => [...cur, ...ok].slice(0, 10));
  }

  /** Mit Anhang: erst hochladen, dann die Nachricht. Bei Fehler bleibt alles im Feld. */
  async function sendFiles() {
    if (upBusy) return;
    setUpBusy(true);
    setUpErr("");
    try {
      const ids: string[] = [];
      for (const f of files) ids.push((await uploadFile(await prepare(f), partner.email)).id);
      const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ toEmail: partner.email, replyTo: reply?.id, body: text.trim().slice(0, 2000), files: ids }) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || "");
      setFiles([]);
      setText("");
      setReply(null);
      await onSent();
    } catch (e) {
      setUpErr((e instanceof Error && e.message) || t("chat.upFail"));
    }
    setUpBusy(false);
  }

  /** Sprachnachricht: hochladen und als eigene Nachricht senden. Scheitert es, sagt es die Zeile über dem Feld. */
  async function sendVoice(file: File, secs: number) {
    setUpBusy(true);
    setUpErr("");
    try {
      const up = await uploadFile(file, partner.email, secs);
      const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ toEmail: partner.email, replyTo: reply?.id, body: "", files: [up.id] }) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || "");
      setReply(null);
      await onSent();
    } catch (e) {
      setUpErr((e instanceof Error && e.message) || t("chat.upFail"));
    }
    setUpBusy(false);
  }
  const voice = useVoice((file, secs) => void sendVoice(file, secs));
  const voiceErr = voice.error === "denied" ? t("chat.voiceDenied") : voice.error === "none" ? t("chat.voiceNone") : "";

  /** Zum zitierten Original springen und es kurz hervorheben. */
  function jumpTo(id: string) {
    const el = document.getElementById(`cm-${id}`);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    setFlash(id);
    window.setTimeout(() => setFlash(""), 1400);
  }

  const [sick, setSick] = useState<{ from: string; to: string } | null>(null);
  const [sickDone, setSickDone] = useState("");

  async function send(body: string, retryOf?: string) {
    const clean = body.trim().slice(0, 2000);
    if (!clean) return;
    const tempId = retryOf || `tmp-${Date.now()}`;
    setPending((list) =>
      retryOf
        ? list.map((p) => (p.tempId === retryOf ? { ...p, failed: false } : p))
        : [...list, { tempId, body: clean, createdAt: new Date().toISOString() }],
    );
    if (!retryOf) setText("");
    const replyTo = retryOf ? undefined : reply?.id;
    if (!retryOf) setReply(null);
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toEmail: partner.email, body: clean, replyTo }),
    }).catch(() => null);
    if (!res?.ok) {
      setPending((list) => list.map((p) => (p.tempId === tempId ? { ...p, failed: true } : p)));
      return;
    }
    const hit = (await res.json().catch(() => null))?.sick as { from: string; to: string } | undefined;
    if (hit) setSick(hit);
    await onSent();
  }

  // „Ich bin krank" geschrieben: ein Tipp meldet es richtig, sonst passiert nichts.
  async function reportSick() {
    if (!sick) return;
    const res = await fetch("/api/absences", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "krank", from: sick.from, to: sick.to }) }).catch(() => null);
    setSick(null);
    setSickDone(res?.ok ? t("ap.sickSent") : t("sd.failed"));
    window.setTimeout(() => setSickDone(""), 5000);
    window.dispatchEvent(new Event("schifta:absences-changed"));
  }
  const sickDay = (k: string) => new Date(`${k}T12:00:00`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });

  const items = useMemo(() => {
    const all = [
      ...messages.map((m) => ({ key: m.id, quote: m.replyTo, body: m.body, files: m.files, place: m.place, at: m.createdAt, mine: m.fromEmail === myEmail, from: m.fromEmail, fromName: m.fromName, readAt: m.readAt, removed: Boolean(m.removedAt), effect: m.effect, state: "ok" as const })),
      ...pending.map((p) => ({ key: p.tempId, quote: undefined as ChatMessage["replyTo"], body: p.body, files: undefined, place: undefined, at: p.createdAt, mine: true, from: myEmail, fromName: "", readAt: undefined, removed: false, effect: undefined as ChatMessage["effect"], state: p.failed ? ("failed" as const) : ("sending" as const) })),
    ].sort((a, b) => a.at.localeCompare(b.at));
    return all;
  }, [messages, pending, myEmail]);

  // Mit Effekt gesendet: spielt beim ersten Ansehen genau einmal (NoteReply.tsx, `effectFresh`).
  const [playing, setPlaying] = useState<Record<string, string>>({});
  const party = useRef(false);
  const [rain, setRain] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const neu = messages.filter((m) => m.effect && !m.removedAt && effectFresh(m.id));
    if (!neu.length) return;
    setPlaying((p) => ({ ...p, ...Object.fromEntries(neu.map((m) => [m.id, m.effect as string])) }));
    if (neu.some((m) => m.effect === "konfetti") && !party.current) { party.current = true; setRain((n) => n + 1); window.setTimeout(() => { party.current = false; setRain(0); }, 4200); }
  }, [messages]);

  const lastMineOk = [...items].reverse().find((i) => i.mine && i.state === "ok")?.key;
  const coarse = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

  return (
    <section ref={sectionRef} className={`ct flex flex-col ${pane ? "is-pane" : "min-h-[60dvh]"}`}>
      {rain > 0 && <Confetti key={rain} />}
      <div className="ct-head flex items-center gap-3">
        <ChatFace p={partner} size={48} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[22px] font-extrabold tracking-[-0.035em]">{partner.name}</h2>
          <p className="truncate text-[14px] font-semibold text-soft">{room ? (partner.members || []).map((m) => (m.email === myEmail ? t("home.you") : m.name.split(" ")[0])).join(", ") : partner.role === "lead" ? t("chat.lead") : t("chat.team")}</p>
        </div>
        {!room && !blocked && (
          <button type="button" onClick={() => setAskBlock(!askBlock)} aria-expanded={askBlock} aria-label={t("cs.more")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-fill">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden><circle cx="5" cy="12" r="2.2" /><circle cx="12" cy="12" r="2.2" /><circle cx="19" cy="12" r="2.2" /></svg>
          </button>
        )}
      </div>

      {askBlock && !blocked && (
        <div className="mt-3 rounded-[24px] bg-fill p-4">
          <p className="text-[15px] font-medium">{t("cs.blockAsk", { name: first })}</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => { setAskBlock(false); void safetyPost({ action: "block", email: partner.email }); }} className="rounded-full bg-ink px-5 py-2.5 text-[15px] font-semibold text-paper">{t("cs.blockYes")}</button>
            <button type="button" onClick={() => setAskBlock(false)} className="rounded-full bg-paper px-4 py-2.5 text-[15px] font-semibold">{t("zf.cancel")}</button>
          </div>
        </div>
      )}
      <div ref={listRef} className="ct-list mt-5 flex flex-1 flex-col">
        {items.length === 0 && (blocked || !rules) ? <div className="flex-1" /> : items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center">
            <ChatFace p={partner} size={84} />
            <p className="mt-5 text-[22px] font-extrabold tracking-[-0.035em]">{room ? partner.name : t("chat.firstMessage", { name: first })}</p>
            <p className="mt-1.5 max-w-[340px] text-[16px] font-medium leading-snug text-soft">{room ? t("chat.roomStart", { name: partner.name }) : t("chat.firstHint")}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {QUICK.map((k) => t(k)).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void send(q)}
                  className="rounded-full bg-fill px-4 py-2.5 text-[15px] font-semibold transition active:scale-95"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ol className="flex flex-col">
            {items.map((m, i) => {
              const prev = items[i - 1];
              const next = items[i + 1];
              const newDay = !prev || new Date(prev.at).toDateString() !== new Date(m.at).toDateString();
              const joinPrev = !newDay && prev && prev.from === m.from && new Date(m.at).getTime() - new Date(prev.at).getTime() < 5 * 60_000;
              const joinNext =
                next &&
                next.from === m.from &&
                new Date(next.at).toDateString() === new Date(m.at).toDateString() &&
                new Date(next.at).getTime() - new Date(m.at).getTime() < 5 * 60_000;
              const r = m.mine
                ? `rounded-[22px] ${joinPrev ? "rounded-tr-[8px]" : ""} ${joinNext ? "rounded-br-[8px]" : ""}`
                : `rounded-[22px] ${joinPrev ? "rounded-tl-[8px]" : ""} ${joinNext ? "rounded-bl-[8px]" : ""}`;
              return (
                <li key={m.key} id={`cm-${m.key}`} className={`${newDay ? "pt-4 first:pt-0" : joinPrev ? "pt-[3px]" : "pt-2.5"} ${flash === m.key ? "ct-flash" : ""}`}>
                  {newDay && <p className="pb-3 text-center text-[14px] font-semibold text-faint">{dayLabel(m.at, t, locale)}</p>}
                  {room && !m.mine && !joinPrev && <p className="ct-who">{(faceOf(m.from)?.name || m.fromName).split(" ")[0]}</p>}
                  <div className={`ct-msg flex items-end gap-2 ${m.mine ? "justify-end" : "justify-start"}`}>
                    {m.mine && !m.removed && m.state === "ok" && (
                      <button type="button" className="ct-re" aria-label={t("chat.reply")} title={t("chat.reply")} onClick={() => { setReply({ id: m.key, name: "", text: quoteText(m, t) }); taRef.current?.focus(); }}>
                        <ReplyGlyph />
                      </button>
                    )}
                    {room && !m.mine && (joinNext ? <span className="w-8 shrink-0" /> : <Avatar name={faceOf(m.from)?.name || m.fromName} email={m.from} avatarUrl={faceOf(m.from)?.avatarUrl} size={32} />)}
                    <div
                      data-fx={playing[m.key]}
                      className={`max-w-[80%] px-4 py-2.5 ${r} ${
                        m.mine ? "bg-ink text-paper" : "bg-fill text-ink"
                      } ${m.state === "sending" ? "opacity-70" : ""}`}
                    >
                      {m.quote && !m.removed && (
                        <button type="button" className="ct-quote" onClick={() => jumpTo(m.quote!.id)}>
                          <b>{m.quote.fromName.split(" ")[0]}</b>
                          <span>{m.quote.text}</span>
                        </button>
                      )}
                      {m.files?.length ? <MessageFiles files={m.files} /> : null}
                      {m.place && <a className="cf-card" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${m.place.lat},${m.place.lng}`}><i><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.4" /></svg></i><span><b>{t("chat.place")}</b>{t("chat.openMap")}</span></a>}
                      {m.removed && <p className="text-[16px] font-medium leading-[1.4] opacity-60">{t("cs.removed")}</p>}
                      {m.body && <p className="whitespace-pre-wrap break-words text-[16px] font-medium leading-[1.4]">{m.body}</p>}
                      {!joinNext && (
                        <p className={`mt-0.5 text-right text-[14px] font-medium tabular-nums ${m.mine ? "text-paper/60" : "text-faint"}`}>
                          {clock(m.at, locale)}
                        </p>
                      )}
                    </div>
                    {!m.mine && !m.removed && (
                      <span className="relative shrink-0">
                        <button type="button" aria-label={t("cs.more")} aria-expanded={menu === m.key} onClick={() => setMenu(menu === m.key ? "" : m.key)} className="grid h-9 w-9 place-items-center rounded-full text-faint">
                          <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden><circle cx="5" cy="12" r="2.2" /><circle cx="12" cy="12" r="2.2" /><circle cx="19" cy="12" r="2.2" /></svg>
                        </button>
                      </span>
                    )}
                  </div>
                  {menu === m.key && (
                    <div className={`ct-menu ${room ? "ml-10" : ""}`}>
                      <button type="button" onClick={() => { setMenu(""); setReply({ id: m.key, name: (faceOf(m.from)?.name || m.fromName).split(" ")[0], text: quoteText(m, t) }); taRef.current?.focus(); }}>
                        <ReplyGlyph />{t("chat.reply")}
                      </button>
                      <button type="button" onClick={() => { setMenu(""); setReport({ with: partner.email, messageId: m.key, email: m.from, name: faceOf(m.from)?.name || m.fromName, text: m.body || m.files?.map((f) => f.name).join(", ") || t("chat.place") }); }} >{t("cs.report")}</button>
                    </div>
                  )}
                  {m.state === "failed" && (
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => void send(m.body, m.key)}
                        className="text-[14px] font-semibold text-danger"
                      >
                        {t("chat.notSent")}
                      </button>
                    </div>
                  )}
                  {m.key === lastMineOk && m.readAt && (
                    <p className="pt-1 text-right text-[14px] font-semibold text-faint">{t("chat.readAt", { time: clock(m.readAt, locale) })}</p>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {(sick || sickDone) && (
          <div className="ct-sick" role="status">
            <b>{sickDone || t("ap.sickAsk")}</b>
            {sick && (
              <span>
                <button type="button" className="is-main" onClick={() => void reportSick()}>{t("ap.sickDo", { when: sick.from === sick.to ? sickDay(sick.from) : `${sickDay(sick.from)} – ${sickDay(sick.to)}` })}</button>
                <button type="button" onClick={() => setSick(null)}>{t("ap.notNow")}</button>
              </span>
            )}
          </div>
        )}
        <div ref={endRef} style={{ height: pane ? 8 : barH + 24 }} aria-hidden />
      </div>

      <form
        ref={barRef}
        onSubmit={(e) => {
          e.preventDefault();
          if (voice.on) return voice.stop(true);
          void (files.length ? sendFiles() : send(text));
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); take(e.dataTransfer.files); }}
        className={pane ? "ct-bar is-pane pt-3" : `ct-bar fixed z-40 px-0 pb-[max(12px,env(safe-area-inset-bottom))] pt-2 ${kb > 0 ? "is-kb" : ""}`}
        style={pane ? undefined : {
          bottom: kb > 0 ? kb + (ios ? 46 : 0) : 0,
          left: box ? box.left : 16,
          width: box ? box.width : "calc(100% - 32px)",
          paddingBottom: kb > 0 ? 8 : undefined,
        }}
      >
        {blocked ? (
          <div className="flex items-center justify-between gap-3 rounded-[26px] bg-fill px-5 py-4 text-[15px] font-semibold">
            {t("cs.isBlocked", { name: first })}
            <button type="button" onClick={() => void safetyPost({ action: "unblock", email: partner.email })} className="shrink-0 rounded-full bg-paper px-4 py-2">{t("cs.unblock")}</button>
          </div>
        ) : !rules ? <ChatRules onDone={() => taRef.current?.focus()} /> : <>
        {(upErr || voiceErr) && <p className="cf-err" role="alert">{upErr || voiceErr}</p>}
        {reply && (
          <div className="ct-reply">
            <span><b>{reply.name ? t("chat.replyTo", { name: reply.name }) : t("chat.replySelf")}</b>{reply.text}</span>
            <button type="button" aria-label={t("chat.replyCancel")} onClick={() => setReply(null)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>
        )}
        {files.length > 0 && <DraftTray files={files} label={t("chat.remove")} onRemove={(i) => setFiles((l) => l.filter((_, k) => k !== i))} />}
        <div className="ct-field flex items-end gap-2 rounded-[26px] p-1.5">
          {/* Am iPhone öffnet genau dieses Feld das Apple-Menü: Mediathek, Kamera, Dateien. */}
          <input ref={pickRef} type="file" multiple className="hidden" onChange={(e) => { take(e.target.files); e.target.value = ""; }} />
          {voice.on ? (
            <button type="button" className="cf-plus" onClick={() => voice.stop(false)} aria-label={t("chat.voiceCancel")} title={t("chat.voiceCancel")}>
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
            </button>
          ) : (
          <button type="button" className="cf-plus" onClick={() => pickRef.current?.click()} aria-label={t("chat.attach")} title={t("chat.attach")}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
          </button>
          )}
          {voice.on && (
            <p className="ct-rec" role="status" aria-live="off">
              <i aria-hidden />
              <b>{mmss(voice.secs)}</b>
              <span>{t("chat.voiceOn")}</span>
            </p>
          )}
          <textarea
            data-own-grow=""
            hidden={voice.on}
            ref={taRef}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !coarse) {
                e.preventDefault();
                void (files.length ? sendFiles() : send(text));
              }
            }}
            onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); take(e.clipboardData.files); } }}
            placeholder={t("chat.messageTo", { name: room ? partner.name : first })}
            aria-label={t("chat.messageTo", { name: partner.name })}
            enterKeyHint="send"
            className="max-h-[140px] min-h-[40px] flex-1 resize-none bg-transparent py-[9px] text-[16px] font-medium leading-[1.4] outline-none placeholder:text-faint"
          />
          {micOk && !voice.on && !upBusy && !text.trim() && !files.length ? (
            <button type="button" onClick={() => void voice.start()} aria-label={t("chat.voice")} title={t("chat.voice")} className="ct-mic grid h-10 w-10 shrink-0 place-items-center rounded-full transition active:scale-90">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg>
            </button>
          ) : (
          <button
            type="submit"
            disabled={upBusy || (!voice.on && !text.trim() && !files.length)}
            aria-label={t("chat.send")}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-paper transition active:scale-90 disabled:opacity-30"
          >
            {upBusy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden /> : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
            </svg>}
          </button>
          )}
        </div>
        </>}
      </form>
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </section>
  );
}

/** Gesicht eines Gesprächs: Person, Objekt oder das ganze Team als kleine Gruppe. */
export function ChatFace({ p, size }: { p: Person; size: number }) {
  if (p.role !== "room") return <Avatar name={p.name} email={p.email} avatarUrl={p.avatarUrl} size={size} />;
  if (p.site) return <ObjectIcon name={p.site} size={size} />;
  return <TeamSwarm people={p.members || []} size={size} />;
}
