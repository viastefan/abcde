"use client";

/** Ein gescanntes Raum-Schild: oben der Raum, fürs Team seine Aufgaben, darunter die Meldung in höchstens zwei Tipps. */
import { useCallback, useEffect, useState } from "react";
import { downscale } from "@/lib/photo";
import type { PublicSign, SignKind } from "@/lib/signs";
import type { TeamView } from "@/lib/signs-team";
import s from "./schild.module.css";

type Data = PublicSign & { mine: { status: "offen" | "in_arbeit" | "erledigt"; day: string } | null; team: TeamView | null };
const KINDS: { id: SignKind; d: string }[] = [
  { id: "sauber", d: "M12 3.5c3 3.6 5.2 6.4 5.200 9.300a5.200 5.200 0 0 1-10.400 0C6.800 9.900 9 7.100 12 3.500zM9.800 13.200a2.300 2.300 0 0 0 2 2.200" },
  { id: "fehlt", d: "M8 9.500h8a2 2 0 0 1 2 2V18a2.500 2.500 0 0 1-2.500 2.500h-7A2.500 2.500 0 0 1 6 18v-6.500a2 2 0 0 1 2-2zM12 9.500V6M8.500 6h5.500a2 2 0 0 1 2 2M9.500 14.500h5" },
  { id: "kaputt", d: "M14.500 6.500a4 4 0 0 1 5 5l-8 8a2.300 2.300 0 0 1-3.300-3.300l8-8M14.500 6.500l1.800 1.800M4.500 4.500l5 5M4.500 7.500l3-3" },
  { id: "sonst", d: "M5 6.500A2.500 2.500 0 0 1 7.500 4h9A2.500 2.500 0 0 1 19 6.500v6a2.500 2.500 0 0 1-2.500 2.500H11l-4 4v-4.050A2.500 2.500 0 0 1 5 12.500zM9 9.500h.01M12 9.500h.01M15 9.500h.01" },
];
const Icon = ({ d, size = 24 }: { d: string; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
const Haken = ({ size = 18, zug = false }: { size?: number; zug?: boolean }) => <svg className={zug ? s.zug : undefined} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.800" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path pathLength={1} d="M5 12.500l4.500 4.500L19 7" /></svg>;

export function SchildWeg({ title, text }: { title: string; text: string }) {
  return <main className={s.page}><section className={s.weg}><h1>{title}</h1><p>{text}</p></section><p className={s.fuss}><a href="/">Stundello</a></p></main>;
}

export default function RaumSchild({ code, first, texts, locale }: { code: string; first: Data; texts: Record<string, string>; locale: string }) {
  const t = (k: string, v: Record<string, string> = {}) => Object.entries(v).reduce((x, [a, b]) => x.replace(`{${a}}`, b), texts[k] || k);
  const [d, setD] = useState(first);
  const [kind, setKind] = useState<SignKind | null>(null);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState("");
  const [web, setWeb] = useState("");
  const [busy, setBusy] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  const store = `stundello-schild-${code}`;

  const load = useCallback(async () => {
    let m = "";
    try { m = localStorage.getItem(store) || ""; } catch { /* ohne Speicher gibt es keinen Stand */ }
    const r = await fetch(`/api/signs/${code}${m ? `?m=${m}` : ""}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setD(await r.json());
  }, [code, store]);
  useEffect(() => {
    void load();
    const back = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [load]);

  async function send() {
    if (!kind || busy) return;
    setBusy("send"); setErr("");
    const r = await fetch(`/api/signs/${code}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, text, web, ...(photo ? { photo } : {}) }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy("");
    if (!r?.ok) return setErr(t(j?.error === "slow" ? "rs.slow" : j?.error === "photo" ? "rs.badPhoto" : "rs.fail"));
    try { if (j?.ticket) localStorage.setItem(store, j.ticket); } catch { /* egal */ }
    setSent(true); setKind(null); setText(""); setPhoto("");
  }
  async function team(key: string, url: string, method: string, body: unknown) {
    if (busy) return;
    setBusy(key); setErr("");
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = r?.ok ? null : await r?.json().catch(() => null);
    if (r?.ok) await load(); else setErr(j?.error || t("rs.fail"));
    setBusy("");
  }

  const m = d.team, day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "long" });
  const open = m?.items.filter((i) => !i.done).length ?? 0;
  return (
    <main className={s.page}>
      <header className={s.kopf}>
        <p>{d.site}</p>
        <h1 style={{ ["--n" as string]: Math.max(9, d.room.length) }}>{d.room}</h1>
        {d.last && <span className={s.last}><Haken />{d.last.ago === 0 ? t("rs.last0") : d.last.ago === 1 ? t("rs.last1") : t("rs.lastN", { day: day(d.last.day) })}</span>}
      </header>

      {m && (
        <section className={s.karte}>
          <div className={s.zeile}><h2>{t("rs.team")}</h2><span className={s.prio} data-a={m.index === 0}>{t("rs.prio", { l: m.letter })}</span></div>
          {m.focus && <p className={s.focus}>{m.focus}</p>}
          {m.items.length > 0 ? (
            <ul className={s.liste}>
              {m.items.map((i) => (
                <li key={i.task + i.area}>
                  <button type="button" role="checkbox" aria-checked={i.done} disabled={i.locked || busy !== ""} onClick={() => void team(i.area, "/api/tasks", "PATCH", { id: i.task, action: "toggle", areaId: i.area, done: !i.done })}>
                    <i>{i.done && <Haken size={15} />}</i><span><b>{i.title}</b>{i.hint && <em>{i.hint}</em>}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : !m.focus && <p className={s.focus}>{t("rs.none")}</p>}
          {m.done ? (
            <div className={s.fertig}><span><Haken />{t("rs.doneBy", { name: m.done.name.split(" ")[0], time: new Date(m.done.at).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" }) })}</span>{(m.lead || m.done.mine) && <button type="button" disabled={busy !== ""} onClick={() => void team("room", "/api/rooms", "POST", { site: m.site, room: m.room, action: "undone" })}>{t("rs.undo")}</button>}</div>
          ) : (
            <button type="button" className={open ? s.ruhig : s.haupt} disabled={busy !== ""} onClick={() => void team("room", "/api/rooms", "POST", { site: m.site, room: m.room, action: "done" })}>{t("rs.done")}</button>
          )}
          {m.lead && <a className={s.link} href="/app?section=inspections">{t("rs.check")}</a>}
        </section>
      )}

      {d.mine && !sent && <section className={s.stand} role="status"><span>{t("rs.mine")}</span><b data-s={d.mine.status}>{t(`rs.${d.mine.status}`)}</b></section>}

      {sent ? (
        <section className={`${s.karte} ${s.danke}`} role="status">
          <Haken size={58} zug /><h2>{t("rs.sent")}</h2><p>{t("rs.sentSub")}</p>
          <button type="button" className={s.ruhig} onClick={() => { setSent(false); void load(); }}>{t("rs.more")}</button>
        </section>
      ) : (
        <section className={s.karte}>
          <h2>{t("rs.ask")}</h2>
          <p className={s.focus}>{t("rs.askSub", { company: d.company })}</p>
          <div className={s.arten} role="radiogroup" aria-label={t("rs.ask")}>
            {KINDS.map((k) => <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} onClick={() => { setKind(k.id); setErr(""); }}><Icon d={k.d} /><span>{t(`rs.${k.id}`)}</span></button>)}
          </div>
          {kind && (
            <div className={s.mehr}>
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={600} placeholder={t(kind === "sonst" ? "rs.noteMust" : "rs.note")} aria-label={t(kind === "sonst" ? "rs.noteMust" : "rs.note")} />
              <input className={s.falle} tabIndex={-1} autoComplete="off" aria-hidden value={web} onChange={(e) => setWeb(e.target.value)} name="web" />
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <div className={s.foto}><img src={photo} alt="" /><button type="button" onClick={() => setPhoto("")}>{t("rs.photoOff")}</button></div>
              ) : (
                <label className={s.kamera}><Icon d="M4 9a2 2 0 0 1 2-2h1.500l1.200-1.800A1.500 1.500 0 0 1 10 4.500h4a1.500 1.500 0 0 1 1.300.7L16.500 7H18a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM12 16a3.200 3.200 0 1 0 0-6.400A3.200 3.200 0 0 0 12 16z" size={21} /><span><b>{t("rs.photo")}</b><em>{t("rs.photoHint")}</em></span>
                  <input type="file" accept="image/*" capture="environment" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const x = await downscale(f).catch(() => ""); if (x) setPhoto(x); else setErr(t("rs.badPhoto")); }} /></label>
              )}
              <button type="button" className={s.haupt} disabled={busy !== "" || (kind === "sonst" && !text.trim() && !photo)} onClick={() => void send()}>{t(busy === "send" ? "rs.sending" : "rs.send")}</button>
            </div>
          )}
        </section>
      )}
      {err && <p className={s.err} role="alert">{err}</p>}
      {!m && <a className={`${s.link} ${s.app}`} href={`stundello://raum/${code}`}>{t("rs.app")}</a>}
      <p className={s.fuss}><a href="/">Stundello</a><a href="/datenschutz#raum-schild">{t("rs.privacy")}</a></p>
    </main>
  );
}
