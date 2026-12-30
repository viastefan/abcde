"use client";

/**
 * Verträge online unterschreiben (Stefan, 16.12.2026): lesen, auf das eigene
 * Feld tippen, mit dem Finger unterschreiben, absenden. Wer etwas ändern will,
 * schreibt es selbst oder sagt es der KI, dann ist die andere Seite dran.
 * Regeln und Unterschriften liegen in lib/agreements.ts.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import type { AgreementSign, AgreementView } from "@/lib/agreements";
import { useT } from "@/lib/i18n/client";
import { TEMPLATES, fillTemplate, prefillValues } from "@/lib/templates";
import { savePdf } from "./PdfTiles";
import Sheet from "./Sheet";

type Person = { email: string; name: string; role: "worker" | "client" };
type Data = { agreements: AgreementView[]; people: Person[]; lead: boolean; company: string };
type Draft = { to: string; title: string; text: string; templateId?: string; note: string };

/** Aus Vorlagen heraus: dieses Dokument jemandem zum Unterschreiben schicken. */
export function sendForSigning(d: { title: string; text: string; templateId?: string }) {
  window.dispatchEvent(new CustomEvent("schifta:agreement-new", { detail: d }));
}

/** Unterschreiben mit Finger, Stift oder Maus: weiche Linie, zugeschnittenes Bild. */
function Pad({ onInk, api }: { onInk: (has: boolean) => void; api: { current: { image: () => string; clear: () => void } | null } }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pen = useRef<{ x: number; y: number; w: number; t: number } | null>(null);
  const box = useRef<[number, number, number, number] | null>(null);
  const way = useRef(0);
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const r = c.getBoundingClientRect();
    const k = Math.min(3, window.devicePixelRatio || 1);
    c.width = Math.round(r.width * k);
    c.height = Math.round(r.height * k);
    g.scale(k, k);
    g.lineCap = "round";
    g.strokeStyle = g.fillStyle = "#191a1b";
    api.current = {
      clear: () => { g.clearRect(0, 0, r.width, r.height); box.current = null; way.current = 0; onInk(false); },
      image: () => {
        const b = box.current;
        if (!b) return "";
        const [x, y, x2, y2] = [Math.max(0, b[0] - 8) * k, Math.max(0, b[1] - 8) * k, Math.min(r.width, b[2] + 8) * k, Math.min(r.height, b[3] + 8) * k];
        const s = Math.min(1, 900 / (x2 - x));
        const out = document.createElement("canvas");
        out.width = Math.max(1, Math.round((x2 - x) * s));
        out.height = Math.max(1, Math.round((y2 - y) * s));
        out.getContext("2d")?.drawImage(c, x, y, x2 - x, y2 - y, 0, 0, out.width, out.height);
        return out.toDataURL("image/png");
      },
    };
    return () => { api.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const at = (e: PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const grow = (x: number, y: number) => { const b = box.current; box.current = b ? [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)] : [x, y, x, y]; };
  return (
    <canvas
      ref={ref}
      className="agr-pad"
      onPointerDown={(e) => { e.preventDefault(); (e.target as HTMLElement).setPointerCapture(e.pointerId); const p = at(e); pen.current = { ...p, w: 2.6, t: e.timeStamp }; grow(p.x, p.y); }}
      onPointerMove={(e) => {
        const g = ref.current?.getContext("2d");
        const o = pen.current;
        if (!g || !o) return;
        const p = at(e);
        const d = Math.hypot(p.x - o.x, p.y - o.y);
        if (d < 0.8) return;
        // Schnell gezogen wird dünner, wie bei einem Füller.
        const w = o.w * 0.7 + Math.max(1.5, 3.6 - (d / Math.max(1, e.timeStamp - o.t)) * 1.1) * 0.3;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(o.x, o.y);
        g.lineTo(p.x, p.y);
        g.stroke();
        pen.current = { ...p, w, t: e.timeStamp };
        grow(p.x, p.y);
        way.current += d;
        if (way.current > 40) onInk(true);
      }}
      onPointerUp={() => { pen.current = null; }}
      onPointerCancel={() => { pen.current = null; }}
    />
  );
}

export default function Agreements({ quiet = false }: { quiet?: boolean }) {
  const { t, locale } = useT();
  const [data, setData] = useState<Data | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [signing, setSigning] = useState(false);
  const [ink, setInk] = useState(false);
  const [edit, setEdit] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [sure, setSure] = useState(false);
  const pad = useRef<{ image: () => string; clear: () => void } | null>(null);
  const field = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/agreements", { cache: "no-store" }).catch(() => null);
    if (r?.ok) setData(await r.json());
  }, []);
  useEffect(() => {
    void load();
    const on = () => void load();
    const start = (e: Event) => { const d = (e as CustomEvent).detail as Omit<Draft, "to" | "note">; setError(""); setDraft({ to: "", note: "", ...d }); };
    const show = (e: Event) => { void load(); setOpenId(String((e as CustomEvent).detail?.id || "")); };
    window.addEventListener("schifta:live-tick", on);
    window.addEventListener("schifta:agreement-new", start);
    window.addEventListener("schifta:agreement", show);
    const wanted = new URLSearchParams(window.location.search).get("vertrag");
    if (wanted) setOpenId(wanted);
    return () => { window.removeEventListener("schifta:live-tick", on); window.removeEventListener("schifta:agreement-new", start); window.removeEventListener("schifta:agreement", show); };
  }, [load]);

  const a = data?.agreements.find((x) => x.id === openId) || null;
  useEffect(() => { setSigning(false); setInk(false); setEdit(null); setNote(""); setAsk(""); setError(""); setSure(false); }, [openId, a?.version]);

  const call = async (method: "POST" | "PATCH", body: Record<string, unknown>, tag: string): Promise<boolean> => {
    if (busy) return false;
    setBusy(tag);
    setError("");
    const r = await fetch("/api/agreements", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r?.ok) { setError(d.error || t("agr.failed")); if (r?.status === 409) void load(); return false; }
    await load();
    if (method === "POST" && d.agreement?.id) setOpenId(d.agreement.id);
    return true;
  };
  /** Text von der KI ändern oder neu schreiben lassen. */
  const ai = async (text: string, templateId: string | undefined, done: (next: string) => void) => {
    if (!ask.trim() || busy) return;
    setBusy("ai");
    setError("");
    const r = await fetch("/api/templates/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, instruction: ask, templateId, fresh: !text.trim() }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r?.ok || typeof d.text !== "string") return setError(d.error || t("agr.failed"));
    done(d.text);
    setAsk("");
  };

  const signOf = (x: AgreementView, side: AgreementSign["side"]) => x.signs.find((s) => s.side === side);
  const state = (x: AgreementView): [string, string] => {
    if (x.status !== "open") return [t(`agr.s.${x.status}`), x.status === "signed" ? "is-good" : "is-off"];
    if (!signOf(x, x.mine)) return [t("agr.s.mine"), "is-now"];
    return [t("agr.s.wait", { name: x.mine === "company" ? x.person.name : x.companyName }), ""];
  };
  const day = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "long" });
  const full = (iso: string) => new Date(iso).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
  const old = useMemo(() => new Set((a?.before || "").split("\n").map((l) => l.trim())), [a?.before]);
  const list = data?.agreements || [];
  const askRow = (text: string, templateId: string | undefined, done: (n: string) => void) => (
    <div className="agr-ask">
      <textarea value={ask} onChange={(e) => setAsk(e.target.value)} rows={2} placeholder={t(text.trim() ? "agr.askEdit" : "agr.askNew")} aria-label={t("agr.ai")} />
      <button type="button" disabled={!ask.trim() || Boolean(busy)} onClick={() => void ai(text, templateId, done)}>{t(busy === "ai" ? "agr.aiBusy" : "agr.ai")}</button>
    </div>
  );

  if (!data || (quiet && !list.length)) return null;
  return (
    <section className="agr" id="agr">
      <header>
        <h3>{t("agr.title")}</h3>
        <button type="button" onClick={() => { setError(""); setDraft({ to: "", title: "", text: "", note: "" }); }}>{t("agr.new")}</button>
      </header>
      {list.length === 0 && <p className="agr-none">{t(data.lead ? "agr.noneLead" : "agr.none")}</p>}
      <ul>
        {list.map((x) => {
          const [label, tone] = state(x);
          return (
            <li key={x.id}>
              <button type="button" onClick={() => setOpenId(x.id)}>
                <span className="agr-leaf" aria-hidden><i className={signOf(x, "company") ? "is-on" : ""} /><i className={signOf(x, "person") ? "is-on" : ""} /></span>
                <span><b>{x.title}</b>{x.mine === "company" ? x.person.name : x.companyName}, {day(x.updatedAt)}</span>
                <em className={tone}>{label}</em>
              </button>
            </li>
          );
        })}
      </ul>

      <Sheet open={Boolean(a)} onClose={() => setOpenId(null)} label={a?.title || t("agr.title")} size="lg">
        {a && (
          <div className="agr-d">
            <h2>{a.title}</h2>
            <p className="agr-sub">{a.companyName} {t("agr.and")} {a.person.name}{a.version > 1 ? `, ${t("agr.version", { n: a.version })}` : ""}</p>
            {a.paper && a.status === "open" && <p className="agr-paper">{a.paper}</p>}
            {a.gaps && a.status === "open" && edit === null && <p className="agr-paper">{t("agr.gapsOpen")}</p>}
            {a.version > 1 && a.status === "open" && (() => { const s = [...a.steps].reverse().find((z) => z.what === "changed"); return s ? <p className="agr-change"><b>{t("agr.changedBy", { name: s.name })}</b>{s.note || t("agr.changedHint")}</p> : null; })()}

            {edit !== null ? (
              <>
                {askRow(edit, a.templateId, setEdit)}
                <textarea className="agr-text" rows={16} value={edit} onChange={(e) => setEdit(e.target.value)} aria-label={t("agr.text")} />
                <input className="agr-in" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("agr.why")} aria-label={t("agr.why")} maxLength={400} />
                {error && <p className="sd-err" role="alert">{error}</p>}
                <div className="agr-do">
                  <button type="button" className="is-main" disabled={Boolean(busy) || edit.trim() === a.text.trim()} onClick={() => void call("PATCH", { id: a.id, version: a.version, action: "change", text: edit, note }, "change")}>{t(busy === "change" ? "area.loading" : "agr.sendChange")}</button>
                  <button type="button" onClick={() => setEdit(null)}>{t("agr.back")}</button>
                </div>
              </>
            ) : (
              <>
                <article className="agr-sheet">
                  {a.text.split("\n").map((l, i) => {
                    const s = l.trim();
                    if (!s) return <br key={i} />;
                    const head = s.length < 80 && /^(§\s*\d+|\d{1,2}\.\s+\S)/.test(s);
                    return <p key={i} className={`${head ? "is-head" : ""} ${a.before && a.status === "open" && !old.has(s) ? "is-new" : ""}`}>{l}</p>;
                  })}
                  <div className="agr-signs">
                    {(["company", "person"] as const).map((side) => {
                      const s = signOf(a, side);
                      const who = side === "company" ? a.companyName : a.person.name;
                      const mine = side === a.mine && !s && a.status === "open" && !a.gaps && !a.paper;
                      return (
                        <div key={side} ref={mine ? field : undefined} className={`${mine ? "is-mine" : ""} ${mine && signing ? "is-open" : ""}`}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {s ? <img src={s.image} alt={t("agr.signOf", { name: s.name })} /> : mine ? (signing ? <Pad onInk={setInk} api={pad} /> : <button type="button" onClick={() => setSigning(true)}>{t("agr.here")}</button>) : <span className="agr-gap">{a.status === "open" ? t("agr.open") : ""}</span>}
                          <hr />
                          <small><b>{s?.name || who}</b>{s ? full(s.at) : side === "company" ? t("agr.forCompany") : t("agr.person")}</small>
                        </div>
                      );
                    })}
                  </div>
                </article>
                {error && <p className="sd-err" role="alert">{error}</p>}
                <div className="agr-do">
                  {a.status === "open" && !a.gaps && !a.paper && !signOf(a, a.mine) && (signing ? (
                    <>
                      <button type="button" className="is-main" disabled={!ink || Boolean(busy)} onClick={() => void call("PATCH", { id: a.id, version: a.version, action: "sign", image: pad.current?.image() || "" }, "sign")}>{t(busy === "sign" ? "area.loading" : "agr.signSend")}</button>
                      <button type="button" disabled={Boolean(busy)} onClick={() => pad.current?.clear()}>{t("agr.again")}</button>
                    </>
                  ) : <button type="button" className="is-main" onClick={() => { setSigning(true); window.setTimeout(() => field.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 60); }}>{t("agr.sign")}</button>)}
                  {!signing && a.status === "open" && <button type="button" className={a.gaps ? "is-main" : ""} onClick={() => { setError(""); setEdit(a.text); }}>{t(a.gaps ? "agr.fill" : "agr.change")}</button>}
                  {!signing && <button type="button" disabled={Boolean(busy)} onClick={async () => { setBusy("pdf"); if (!(await savePdf(`/api/agreements/pdf?id=${a.id}`))) setError(t("agr.failed")); setBusy(""); }}>{t("agr.pdf")}</button>}
                  {!signing && a.status === "open" && (() => { const act = a.from === a.mine ? "withdraw" : "decline"; return <button type="button" className="is-red" disabled={Boolean(busy)} onClick={() => (sure ? void call("PATCH", { id: a.id, version: a.version, action: act }, act) : setSure(true))}>{t(sure ? "agr.sure" : `agr.${act}`)}</button>; })()}
                </div>
                <ol className="agr-steps">{[...a.steps].reverse().map((s, i) => <li key={i}><b>{t(`agr.w.${s.what}`, { name: s.name })}</b>{full(s.at)}{s.note ? `, ${s.note}` : ""}</li>)}</ol>
              </>
            )}
          </div>
        )}
      </Sheet>

      <Sheet open={Boolean(draft)} onClose={() => setDraft(null)} label={t("agr.new")} size="lg">
        {draft && (
          <div className="agr-d">
            {/* Klar gegliedert (Stefan, 25.12.2026): Titel sagt, was das Fenster tut, jede Gruppe hat eine kleine Beschriftung. */}
            <h2>{t(data.lead ? "agr.new" : "agr.newBoss")}</h2>
            {data.lead && <p className="agr-lab">{t("agr.newTitle")}</p>}
            {data.lead && (data.people.length ? (
              <div className="nb-chips" role="group" aria-label={t("agr.to")}>
                {data.people.map((p) => <button key={p.email} type="button" aria-pressed={draft.to === p.email} onClick={() => setDraft({ ...draft, to: p.email })}>{p.name}</button>)}
              </div>
            ) : <p className="agr-sub">{t("agr.noPeople")}</p>)}
            {data.lead && !draft.text && <p className="agr-lab">{t("agr.tplLabel")}</p>}
            {data.lead && !draft.text && (
              <div className="agr-tpl">
                {TEMPLATES.map((x) => (
                  <button key={x.id} type="button" onClick={() => {
                    const who = data.people.find((p) => p.email === draft.to)?.name;
                    const v = { ...prefillValues(x, { company: data.company }), ...(who ? { mitarbeiter: who, kunde: who } : {}) };
                    setDraft({ ...draft, templateId: x.id, title: who ? `${x.title} ${who}` : x.title, text: fillTemplate(x.body, v, x.fields) });
                  }}>{x.title}</button>
                ))}
              </div>
            )}
            <label className="agr-f"><span>{t("agr.name")}</span>
              <input className="agr-in" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={140} />
            </label>
            {askRow(draft.text, draft.templateId, (text) => setDraft((d) => (d ? { ...d, text } : d)))}
            <label className="agr-f"><span>{t("agr.text")}</span>
              <textarea className="agr-text" rows={14} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
            </label>
            {/_{4,}/.test(draft.text.replace(/\n\s*_{12,}\s*\n\s*Ort, Datum[\s\S]*$/, "")) && <p className="agr-paper">{t("agr.gaps")}</p>}
            {error && <p className="sd-err" role="alert">{error}</p>}
            <div className="agr-do">
              <button type="button" className="is-main" disabled={Boolean(busy) || (data.lead && !draft.to) || !draft.title.trim() || draft.text.trim().length < 20} onClick={async () => { if (await call("POST", draft, "send")) setDraft(null); }}>{t(busy === "send" ? "area.loading" : "agr.send")}</button>
            </div>
          </div>
        )}
      </Sheet>
    </section>
  );
}
