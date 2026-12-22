"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { WordLoader } from "./Logo";

/**
 * Ansagen der Leitung mit Lesebestätigung (Stefan, 22.12.2026).
 * Leitung: schreibt an alle und sieht je Ansage, wer gelesen hat und wer noch fehlt.
 * Team: liest und bestätigt mit einem Tipp. Daten: /api/chat/ansagen.
 */
export type AnnItem = {
  id: string;
  body: string;
  fromName: string;
  createdAt: string;
  mine: boolean;
  readAt: string | null;
  needsMe: boolean;
  total?: number;
  read?: { name: string; at: string }[];
  open?: { name: string }[];
};
export type AnnData = { lead: boolean; items: AnnItem[] };

export const annUnread = (d: AnnData | null) => (d ? d.items.filter((a) => a.needsMe && !a.readAt).length : 0);

export function AnnGlyph({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  );
}

const Check = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);

export default function Announcements({ data, pane, onChanged }: { data: AnnData | null; pane: boolean; onChanged: () => Promise<void> }) {
  const { t, locale } = useT();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [open, setOpen] = useState("");
  // Handy: das Feld steht wie im Gespräch fest am unteren Rand, so breit wie die Seite darüber.
  const sectionRef = useRef<HTMLElement | null>(null);
  const [box, setBox] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const el = sectionRef.current;
    if (!el || pane) return;
    const fit = () => { const r = el.getBoundingClientRect(); setBox({ left: r.left, width: r.width }); };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    return () => { ro.disconnect(); window.removeEventListener("resize", fit); };
  }, [pane]);
  const when = (iso: string) => {
    const d = new Date(iso);
    const time = d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false });
    return d.toDateString() === new Date().toDateString() ? `${t("common.today")}, ${time}` : `${d.toLocaleDateString(locale, { day: "numeric", month: "short" })}, ${time}`;
  };

  async function send() {
    const body = text.trim().slice(0, 2000);
    if (!body || busy) return;
    setBusy("send");
    setErr("");
    const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ broadcast: true, body }) }).catch(() => null);
    if (res?.ok) {
      setText("");
      await onChanged();
    } else setErr(((await res?.json().catch(() => null)) as { error?: string } | null)?.error || t("sd.failed"));
    setBusy("");
  }

  async function confirm(id: string) {
    if (busy) return;
    setBusy(id);
    setErr("");
    const res = await fetch("/api/chat/ansagen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    if (res?.ok) await onChanged();
    else setErr(t("sd.failed"));
    setBusy("");
  }

  return (
    <section ref={sectionRef} className={`ct an flex flex-col ${pane ? "is-pane" : "min-h-[60dvh]"}`}>
      <div className="ct-head flex items-center gap-3">
        <span className="an-face"><AnnGlyph size={24} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[22px] font-extrabold tracking-[-0.035em]">{t("ann.title")}</h2>
          <p className="truncate text-[14px] font-semibold text-soft">{t("ann.sub")}</p>
        </div>
      </div>

      <div className="an-list mt-5 flex-1" style={!pane && data?.lead ? { paddingBottom: 112 } : undefined}>
        {!data ? <WordLoader className="py-10" /> : data.items.length === 0 ? (
          <p className="an-empty">{t(data.lead ? "ann.emptyLead" : "ann.empty")}</p>
        ) : (
          <ul>
            {data.items.map((a) => {
              const n = a.read?.length || 0;
              const total = a.total || 0;
              return (
                <li key={a.id} className={`an-card ${a.needsMe && !a.readAt ? "is-new" : ""}`}>
                  <p className="an-meta"><b>{a.mine ? t("home.you") : a.fromName}</b><time>{when(a.createdAt)}</time></p>
                  <p className="an-body">{a.body}</p>
                  {a.needsMe && (a.readAt ? (
                    <p className="an-ok"><Check />{t("ann.confirmed", { time: when(a.readAt) })}</p>
                  ) : (
                    <button type="button" className="an-btn" disabled={busy === a.id} onClick={() => void confirm(a.id)}>
                      {busy === a.id ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden /> : <Check />}
                      {t("ann.confirm")}
                    </button>
                  ))}
                  {data.lead && a.total !== undefined && (
                    <div className="an-stat">
                      <button type="button" aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? "" : a.id)}>
                        <span>{total === 0 ? t("ann.nobody") : n === total ? t("ann.allRead") : t("ann.readOf", { n, total })}</span>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={open === a.id ? "is-up" : ""}><path d="m6 9 6 6 6-6" /></svg>
                      </button>
                      {total > 0 && <i className="an-bar" aria-hidden><i style={{ width: `${(n / total) * 100}%` }} /></i>}
                      {open === a.id && total > 0 && (
                        <div className="an-who">
                          {a.open && a.open.length > 0 && <><h4>{t("ann.open")}</h4><ul>{a.open.map((p) => <li key={p.name}>{p.name}</li>)}</ul></>}
                          {a.read && a.read.length > 0 && <><h4>{t("ann.read")}</h4><ul>{a.read.map((p) => <li key={p.name}><span>{p.name}</span><time>{when(p.at)}</time></li>)}</ul></>}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {data?.lead && (
        <form
          className={pane ? "ct-bar is-pane pt-3" : "ct-bar fixed bottom-0 z-40 pb-[max(12px,env(safe-area-inset-bottom))] pt-2"}
          style={pane ? undefined : { left: box ? box.left : 16, width: box ? box.width : "calc(100% - 32px)" }}
          onSubmit={(e) => { e.preventDefault(); void send(); }}
        >
          {err && <p className="cf-err" role="alert">{err}</p>}
          <div className="ct-field flex items-end gap-2 rounded-[26px] p-1.5">
            <textarea
              rows={1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t("ann.write")}
              aria-label={t("ann.write")}
              className="max-h-[140px] min-h-[40px] flex-1 resize-none bg-transparent py-[9px] pl-4 text-[16px] font-medium leading-[1.4] outline-none placeholder:text-faint"
            />
            <button type="submit" disabled={Boolean(busy) || !text.trim()} aria-label={t("ann.send")} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-paper transition active:scale-90 disabled:opacity-30">
              {busy === "send" ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden /> : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" /></svg>}
            </button>
          </div>
        </form>
      )}
      {!data?.lead && err && <p className="cf-err" role="alert">{err}</p>}
    </section>
  );
}
