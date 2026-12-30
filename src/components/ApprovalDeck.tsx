"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Avatar from "./Avatar";
import { usePretty } from "./Protection";
import ApproveDialog, { type ApproveAsk } from "./ApproveDialog";
import { timeAsk } from "./TimeApprovals";
import type { OpenTime } from "./TimeApprovals";
import { useSiteColors } from "@/lib/site-look";

/**
 * Zeiten freigeben als Kartenstapel auf dem Handy, wie in der iPhone-App (26.12.2026): nach rechts freigeben, nach links
 * zurückschicken, dieselben zwei Wege als Tasten. Freigegebenes geht nach vier Sekunden raus, bis dahin reicht „Rückgängig".
 * Die Android-App zeigt diese Seite ebenfalls. Idee: beui.dev.
 */
const REACH = 110;
type Decide = (ids: string[], how: "freigegeben" | "zurueck", comment?: string) => Promise<void> | void;

export default function ApprovalDeck({ times, busy, decide }: { times: OpenTime[]; busy: boolean; decide: Decide }) {
  const f = usePretty();
  const color = useSiteColors();
  const [waiting, setWaiting] = useState<string[]>([]);
  const [sending, setSending] = useState<string[]>([]);
  const [drag, setDrag] = useState({ x: 0, y: 0, on: false });
  const [away, setAway] = useState(false);
  const [back, setBack] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  const start = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef<string[]>([]);
  const latest = useRef(decide);
  useEffect(() => { latest.current = decide; });
  const [ask, setAsk] = useState<ApproveAsk | null>(null);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    const ids = held.current;
    if (!ids.length) return;
    held.current = [];
    setWaiting([]);
    setSending((s) => [...s, ...ids]);
    await latest.current(ids, "freigegeben");
    // Ging etwas schief, steht die Karte danach wieder im Stapel.
    setSending((s) => s.filter((id) => !ids.includes(id)));
  }, []);
  useEffect(() => {
    const go = () => void flush();
    window.addEventListener("pagehide", go);
    return () => { window.removeEventListener("pagehide", go); go(); };
  }, [flush]);

  const rows = times.filter((t) => !t.own && !waiting.includes(t.id) && !sending.includes(t.id));
  // Auffälliges zuerst: das braucht einen Blick, der Rest geht schnell.
  const hintsOf = (t: OpenTime) => (t.check?.points || []).filter((p) => p.level === "hinweis");
  const stack = [...rows.filter((t) => hintsOf(t).length), ...rows.filter((t) => !hintsOf(t).length)];
  const fine = rows.filter((t) => !hintsOf(t).length);
  const top = stack[0];
  const tall = stack.slice(0, 3).some((t) => hintsOf(t).length + (t.note ? 1 : 0) > 1);

  function approve(id: string) {
    held.current = [...held.current, id];
    setWaiting(held.current);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 4000);
  }
  function undo() {
    if (timer.current) clearTimeout(timer.current);
    held.current = [];
    setWaiting([]);
  }
  function release(vx: number) {
    start.current = null;
    const far = Math.abs(drag.x) > REACH || (Math.abs(drag.x) > 46 && Math.abs(vx) > 0.6 && Math.sign(vx) === Math.sign(drag.x));
    if (!far || !top) return setDrag({ x: 0, y: 0, on: false });
    if (drag.x < 0) { setDrag({ x: 0, y: 0, on: false }); setBack(top.id); return; }
    setAway(true);
    setDrag({ x: window.innerWidth + 80, y: drag.y, on: false });
    setTimeout(() => { approve(top.id); setAway(false); setDrag({ x: 0, y: 0, on: true }); requestAnimationFrame(() => setDrag({ x: 0, y: 0, on: false })); }, 200);
  }

  const bar = waiting.length > 0
    ? <button type="button" onClick={undo} className="ad-link">{f.t("zf.undo")}</button>
    : fine.length > 1 ? <button type="button" disabled={busy} onClick={() => setAsk(timeAsk(f, fine, () => decide(fine.map((r) => r.id), "freigegeben")))} className="ad-link">{f.t("zf.fine", { n: fine.length })}</button> : null;

  if (!top) return waiting.length ? <div className="ad-foot"><span>{f.t("zf.none")}</span>{bar}</div> : <p className="mt-3 text-[15px] font-medium text-soft">{f.t("zf.none")}</p>;
  return (
    <div className="ad">
      <div className="ad-deck" data-tall={tall || undefined}>
        {stack.slice(0, 3).map((t, i) => {
          const front = i === 0;
          const pull = Math.min(1, Math.abs(drag.x) / 220);
          const depth = front ? 0 : Math.max(0, i - pull);
          const hints = hintsOf(t);
          return (
            <article
              key={t.id} className="ad-card" aria-hidden={!front || undefined} data-drag={(front && drag.on) || undefined}
              style={{
                zIndex: 3 - i, ["--ad" as string]: color(t.label),
                transform: front ? `translate(${drag.x}px, ${drag.y * 0.2}px) rotate(${drag.x / 26}deg)` : `translateY(${13 * depth}px) scale(${1 - 0.05 * depth})`,
              }}
              onPointerDown={front && !away ? (e) => { start.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId }; } : undefined}
              onPointerMove={front && !away ? (e) => {
                const s = start.current;
                if (!s) return;
                const x = e.clientX - s.x, y = e.clientY - s.y;
                if (!drag.on) {
                  if (Math.abs(x) < 10 || Math.abs(x) < Math.abs(y)) return;
                  e.currentTarget.setPointerCapture(s.id);
                }
                setDrag({ x, y, on: true });
              } : undefined}
              onPointerUp={front && !away ? (e) => { const s = start.current; if (s && drag.on) release((e.clientX - s.x) / Math.max(1, e.timeStamp - s.t)); start.current = null; } : undefined}
              onPointerCancel={front && !away ? () => { start.current = null; setDrag({ x: 0, y: 0, on: false }); } : undefined}
            >
              {front && drag.x !== 0 && !away && <b className="ad-mark" data-left={drag.x < 0 || undefined} style={{ opacity: Math.min(1, Math.abs(drag.x) / REACH) }}>{f.t(drag.x > 0 ? "zf.ok" : "zf.back")}</b>}
              <header>
                <div className="ad-who">
                  <Avatar name={t.userName} email={t.userEmail} size={46} noMenu />
                  <span><b>{t.userName}</b><i>{t.label || f.t("prot.noPlace")}</i></span>
                </div>
                <strong>{f.dur(t.netMinutes)}</strong>
              </header>
              <div className="ad-body">
                <p>{f.weekday(t.startAt)}, {f.clock(t.startAt)}–{t.endAt ? f.clock(t.endAt) : "…"}{t.breakMinutes > 0 ? `, ${f.t("zf.break", { n: t.breakMinutes })}` : ""}</p>
                {hints.length === 0 && !t.note && <b>{f.t("zf.fits")}</b>}
                {hints.slice(0, 3).map((p) => <b key={p.code}>{f.point(p)}</b>)}
                {t.note && <p>{f.t("prot.said", { text: t.note })}</p>}
              </div>
            </article>
          );
        })}
      </div>
      {back === top.id ? (
        <div className="ad-why">
          <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder={f.t("zf.why")} aria-label={f.t("zf.why")} autoFocus />
          <div className="ad-keys">
            <button type="button" onClick={() => { setBack(null); setWhy(""); }}>{f.t("zf.cancel")}</button>
            <button type="button" data-main disabled={busy || why.trim().length < 3} onClick={() => { void decide([top.id], "zurueck", why.trim()); setBack(null); setWhy(""); }}>{f.t("zf.back")}</button>
          </div>
        </div>
      ) : (
        <div className="ad-keys">
          <button type="button" disabled={busy} onClick={() => setBack(top.id)}>{f.t("zf.back")}</button>
          <button type="button" data-main disabled={busy} onClick={() => approve(top.id)}>{f.t("zf.ok")}</button>
        </div>
      )}
      <ApproveDialog ask={ask} onClose={() => setAsk(null)} />
      <div className="ad-foot"><span>{f.t(stack.length === 1 ? "zf.one" : "zf.many", { n: stack.length })}</span>{bar}</div>
      {times.some((t) => t.own) && <p className="ad-own">{f.t("zf.own")}</p>}
    </div>
  );
}
