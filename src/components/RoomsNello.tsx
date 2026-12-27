"use client";

import { useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { letterOf, colorOf, glyphOf, type Room } from "@/lib/rooms-data";
import type { DraftRoom } from "@/lib/rooms-draft";
import { useSpeechInput } from "@/lib/useSpeechInput";

/**
 * Räume und Prioritäten mit Nello (Stefan, 26.12.2026, 17:14), wie auf dem iPhone (Views/NelloRooms.swift): ein Satz ordnet, ergänzt,
 * benennt um und sagt, worauf es ankommt. Man kann weiterreden; gespeichert wird erst mit „Übernehmen".
 */
export default function RoomsNello({ site, rooms, busy, onSave, onClose }: { site: string; rooms: Room[]; busy: boolean; onSave: (list: DraftRoom[]) => Promise<unknown>; onClose: () => void }) {
  const { t } = useT();
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<DraftRoom[] | null>(null);
  const [gone, setGone] = useState<DraftRoom[]>([]);
  const [wait, setWait] = useState(false);
  const [err, setErr] = useState("");
  const base = useRef("");
  const box = useRef<HTMLTextAreaElement | null>(null);
  const speech = useSpeechInput({
    onInterim: (x) => setText(`${base.current} ${x}`.trim()),
    onFinal: (x) => { base.current = `${base.current} ${x}`.trim(); setText(base.current); },
  });
  const list: DraftRoom[] = draft || rooms.map((r) => ({ id: r.id, name: r.name, focus: r.focus || "" }));
  const ideas = list.length > 1 ? [t("rn.first", { r: list[list.length - 1].name }), t("rn.last", { r: list[0].name }), t("rn.add")] : [t("rn.start")];

  async function tell(words: string) {
    if (wait || !words.trim()) return;
    if (speech.listening) speech.stop();
    setWait(true); setErr("");
    const r = await fetch("/api/rooms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ site, action: "tell", text: words, ...(draft ? { rooms: draft } : {}) }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setWait(false);
    if (!r?.ok || !j?.draft) return setErr(j?.error || t("nf.failed"));
    setDraft(j.draft); setGone(j.removed || []); setText(""); base.current = "";
  }

  return (
    <div className="rn">
      <h2>{t("rn.title")}<span>{site}</span></h2>
      <div className="nf-box">
        <textarea ref={box} rows={2} value={text} placeholder={t("rn.hint")} aria-label={t("rn.title")} onChange={(e) => { base.current = e.target.value; setText(e.target.value); }}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void tell(text); } }} />
        <div className="nf-row">
          {speech.supported && <button type="button" className={`nf-mic ${speech.listening ? "is-on" : ""}`} aria-pressed={speech.listening} aria-label={t("nf.speak")} onClick={() => { base.current = text.trim(); speech.start(); }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
          </button>}
          <span>{speech.listening ? t("nf.listening") : ""}</span>
          <button type="button" className="nf-go" disabled={wait || !text.trim()} onClick={() => void tell(text)}>{t(wait ? "nf.reading" : "rn.go")}</button>
        </div>
      </div>
      {(err || speech.error) && <p className="nf-err" role="alert">{err || speech.error}</p>}
      <div className="rn-ideas">{ideas.map((x) => <button key={x} type="button" disabled={wait} onClick={() => void tell(x)}>{x}</button>)}</div>
      <ul className="rm-list">
        {list.map((r, i) => (
          <li key={r.id || `neu-${r.name}`}><div>
            <span className="rm-p" style={{ ["--p" as string]: colorOf(i), color: glyphOf(i), width: 40, height: 40, fontSize: 20 }} aria-hidden>{letterOf(i)}</span>
            <span className="min-w-0 flex-1"><b>{r.name}</b>{r.focus}</span>
            {r.change && <em className="rn-tag">{t(`rn.${r.change}`)}</em>}
          </div></li>
        ))}
      </ul>
      {gone.map((r) => <p key={r.id || r.name} className="rn-gone"><s>{r.name}</s><button type="button" onClick={() => { setGone(gone.filter((x) => x !== r)); setDraft([...list, r]); }}>{t("rn.keep")}</button></p>)}
      {draft && (
        <div className="rn-foot">
          <button type="button" onClick={() => { setDraft(null); setGone([]); }}>{t("rn.drop")}</button>
          <button type="button" data-main disabled={busy} onClick={async () => { if (await onSave(draft)) onClose(); }}>{t("rn.take")}</button>
        </div>
      )}
    </div>
  );
}
