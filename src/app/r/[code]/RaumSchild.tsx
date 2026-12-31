"use client";

/**
 * Ein gescanntes Raum-Schild (Aussehen neu seit 31.12.2026: kein Blau, weiße Karten auf Hellgrau, Zeichen in weißen Mulden). Oben der Raum, darunter eine Karte je Sache.
 * Es fragt immer nur eine Sache: erst was los ist, nach dem Tipp klappen die anderen Kacheln weg und die Einzelheiten kommen.
 */
import { useCallback, useEffect, useState } from "react";
import { S_PATH } from "@/lib/brand-s";
import { downscale } from "@/lib/photo";
import type { PublicSign, SignKind } from "@/lib/signs";
import type { TeamView } from "@/lib/signs-team";
import Leiste from "@/components/neu/Leiste";
import Sterne from "./Sterne";
import s from "./schild.module.css";

type Stand = "offen" | "in_arbeit" | "erledigt";
type Data = PublicSign & { stars?: number; mine: { status: Stand; day: string } | null; team: TeamView | null };
/** Zeichen: Lucide (ISC), dieselbe Familie wie in der App. */
const KINDS: { id: SignKind; d: string }[] = [
  { id: "sauber", d: "M7 16.300c2.200 0 4-1.830 4-4.050 0-1.160-.570-2.260-1.710-3.190S7.290 6.750 7 5.300c-.290 1.450-1.140 2.840-2.290 3.760S3 11.100 3 12.250c0 2.220 1.800 4.050 4 4.050zM12.560 6.600A10.970 10.970 0 0 0 14 3.020c.500 2.500 2 4.900 4 6.500s3 3.500 3 5.500a6.980 6.980 0 0 1-11.910 4.970" },
  { id: "fehlt", d: "M8 9h8a3 3 0 0 1 3 3v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7a3 3 0 0 1 3-3zM12 9V4M8 4h7a3 3 0 0 1 3 3M9.500 15h5" },
  { id: "kaputt", d: "M14.700 6.300a1 1 0 0 0 0 1.400l1.600 1.600a1 1 0 0 0 1.400 0l3.106-3.105c.320-.322.863-.220.983.218a6 6 0 0 1-8.259 7.057l-7.910 7.910a1 1 0 0 1-2.999-3l7.910-7.910a6 6 0 0 1 7.057-8.259c.438.120.540.662.219.984z" },
  { id: "sonst", d: "M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.710.710 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2zM8 11h.010M12 11h.010M16 11h.010" },
];
const Icon = ({ d, size = 24, w = 1.8 }: { d: string; size?: number; w?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
const Haken = ({ size = 18, zug = false }: { size?: number; zug?: boolean }) => <svg className={zug ? s.zug : undefined} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.800" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path pathLength={1} d="M5 12.500l4.500 4.500L19 7" /></svg>;
const Zeichen = () => <svg className={s.grossS} viewBox="0 0 758 1000" aria-hidden><path d={S_PATH} /></svg>;

export function SchildWeg({ title, text }: { title: string; text: string }) {
  return <main className={s.page}><Leiste /><header className={s.kopf}><Zeichen /><h1 style={{ ["--n" as string]: title.length }}>{title}</h1><p className={s.unter}>{text}</p></header><div className={s.blatt}><p className={s.fuss}><a href="/">Stundello</a></p></div></main>;
}

const STUFEN: Stand[] = ["offen", "in_arbeit", "erledigt"];

/** `probe`: das Muster von der Website. Es läuft ganz im Browser, nichts geht an den Server. */
export default function RaumSchild({ code, first, texts, locale, probe = false }: { probe?: boolean; code: string; first: Data; texts: Record<string, string>; locale: string }) {
  const t = (k: string, v: Record<string, string> = {}) => Object.entries(v).reduce((x, [a, b]) => x.replace(`{${a}}`, b), texts[k] || k);
  const [d, setD] = useState(first);
  const [kind, setKind] = useState<SignKind | null>(null);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState("");
  const [web, setWeb] = useState("");
  const [busy, setBusy] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  const [zettel, setZettel] = useState<string | null>(null);
  const store = `stundello-schild-${code}`;

  const load = useCallback(async () => {
    if (probe) return;
    let m = "", b = "";
    try { m = localStorage.getItem(store) || ""; b = localStorage.getItem(`${store}-b`) || ""; } catch { /* ohne Speicher gibt es keinen Stand */ }
    const q = new URLSearchParams({ ...(m ? { m } : {}), ...(b ? { b } : {}) }).toString();
    const r = await fetch(`/api/signs/${code}${q ? `?${q}` : ""}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setD(await r.json());
  }, [code, store, probe]);
  useEffect(() => {
    void load();
    const back = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [load]);

  async function sterne(body: { stars: number; tags: string[]; text: string }): Promise<string> {
    if (probe) return "";
    let id = "";
    try { id = localStorage.getItem(`${store}-b`) || ""; } catch { /* dann zählt sie neu */ }
    const r = await fetch(`/api/signs/${code}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, id }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) return t(j?.error === "slow" ? "rs.r.slow" : "rs.fail");
    try { if (j?.id) localStorage.setItem(`${store}-b`, j.id); } catch { /* egal */ }
    return "";
  }

  async function send() {
    if (!kind || busy) return;
    if (probe) {
      // Das Muster spielt vor, was danach passiert: angekommen, in Arbeit, erledigt.
      setSent(true); setKind(null); setText(""); setPhoto(""); window.scrollTo({ top: 0, behavior: "smooth" });
      const steht = (status: Stand) => setD((x) => ({ ...x, mine: { status, day: "" } }));
      steht("offen"); setTimeout(() => steht("in_arbeit"), 2200); setTimeout(() => steht("erledigt"), 4600);
      return;
    }
    setBusy("send"); setErr("");
    const r = await fetch(`/api/signs/${code}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, text, web, ...(photo ? { photo } : {}) }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy("");
    if (!r?.ok) return setErr(t(j?.error === "slow" ? "rs.slow" : j?.error === "photo" ? "rs.badPhoto" : "rs.fail"));
    try { if (j?.ticket) localStorage.setItem(store, j.ticket); } catch { /* egal */ }
    setSent(true); setKind(null); setText(""); setPhoto("");
    window.scrollTo({ top: 0, behavior: "smooth" });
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
  const state: Stand | null = sent && !probe ? "offen" : d.mine?.status ?? null;
  const weg = state ? (
    <div className={s.weg} role="status">
      {!sent && <span>{t("rs.mine")}</span>}
      <ol>{STUFEN.map((x, i) => <li key={x} data-an={i <= STUFEN.indexOf(state)} aria-current={x === state ? "step" : undefined}><i />{t(`rs.k.${x}`)}</li>)}</ol>
    </div>
  ) : null;

  return (
    <main className={s.page}>
      <Leiste />
      <header className={s.kopf}>
        <Zeichen />
        <p className={s.ort}>{d.site}</p>
        <h1 style={{ ["--n" as string]: Math.max(7, d.room.length) }}>{d.room}</h1>
        {d.last && <span className={s.last}><Haken />{d.last.ago === 0 ? t("rs.last0") : d.last.ago === 1 ? t("rs.last1") : t("rs.lastN", { day: day(d.last.day) })}</span>}
      </header>

      <div className={s.blatt}>
        {m && (
          <section className={s.teil}>
            <div className={s.zeile}><h2>{t("rs.team")}</h2><span className={s.prio} data-a={m.index === 0}>{t("rs.prio", { l: m.letter })}</span></div>
            {m.focus && <p className={s.leise}>{m.focus}</p>}
            {m.reports.length > 0 && (
              <ul className={s.offen}>
                {m.reports.map((x) => (
                  <li key={x.id}><span><em>{x.again ? t("rs.t.many", { n: String(x.again + 1) }) : t("rs.t.said")}</em><b>{x.text}</b></span><button type="button" disabled={busy !== ""} onClick={() => void team(x.id, `/api/signs/${code}`, "POST", { report: x.id })}>{t("rs.t.solved")}</button></li>
                ))}
              </ul>
            )}
            {m.items.length > 0 ? (
              <ul className={s.liste}>
                {m.items.map((i) => (
                  <li key={i.task + i.area}>
                    <button type="button" role="checkbox" aria-checked={i.done} disabled={i.locked || busy !== ""} onClick={() => void team(i.area, "/api/tasks", "PATCH", { id: i.task, action: "toggle", areaId: i.area, done: !i.done })}>
                      <i>{i.done && <Haken size={16} />}</i><span><b>{i.title}</b>{i.hint && <em>{i.hint}</em>}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : !m.focus && <p className={s.leise}>{t("rs.none")}</p>}
            {m.done ? (
              <div className={s.fertig}><span><Haken />{t("rs.doneBy", { name: m.done.name.split(" ")[0], time: new Date(m.done.at).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" }) })}</span>{(m.lead || m.done.mine) && <button type="button" disabled={busy !== ""} onClick={() => void team("room", "/api/rooms", "POST", { site: m.site, room: m.room, action: "undone" })}>{t("rs.undo")}</button>}</div>
            ) : (
              <button type="button" className={open ? s.ruhig : s.haupt} disabled={busy !== ""} onClick={() => void team("room", "/api/rooms", "POST", { site: m.site, room: m.room, action: "done" })}>{t("rs.done")}</button>
            )}
            {m.done && m.next && <p className={s.weiter}><span>{t("rs.t.next")}</span><b>{m.next.name}</b><em>{t("rs.prio", { l: m.next.letter })}</em></p>}
            {m.done && !m.next && <p className={s.weiter}><b>{t("rs.t.all")}</b></p>}
            {zettel === null ? (
              <button type="button" className={s.zettel} onClick={() => setZettel(m.note?.text || "")}>{m.note ? <><em>{t("rs.t.noteBy", { name: m.note.name })}</em><b>{m.note.text}</b></> : <b>{t("rs.t.note")}</b>}</button>
            ) : (
              <form className={s.satz} onSubmit={(e) => { e.preventDefault(); void team("note", "/api/rooms", "POST", { site: m.site, room: m.room, action: "note", text: zettel }).then(() => setZettel(null)); }}>
                <input autoFocus value={zettel} onChange={(e) => setZettel(e.target.value)} maxLength={200} placeholder={t("rs.t.noteHint")} aria-label={t("rs.t.note")} />
                <button type="submit" disabled={busy !== ""}>{t("rs.t.keep")}</button>
              </form>
            )}
            {m.lead && <a className={s.link} href="/app?section=inspections">{t("rs.check")}</a>}
          </section>
        )}

        {sent ? (
          <section className={`${s.teil} ${s.danke}`}>
            <Haken size={76} zug /><h2>{t("rs.sent")}</h2><p>{t("rs.sentSub")}</p>
            {weg}
            <button type="button" className={s.ruhig} onClick={() => { setSent(false); void load(); }}>{t("rs.more")}</button>
          </section>
        ) : (
          <>
            {weg}
            {!m && !kind && <Sterne t={t} start={d.stars || 0} sende={sterne} />}
            <section className={s.teil}>
              <h2>{t(kind || m ? "rs.ask" : "rs.ask2")}</h2>
              <div className={s.arten} data-offen={!kind} role="radiogroup" aria-label={t("rs.ask")}>
                {KINDS.map((k) => (
                  <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} tabIndex={kind && kind !== k.id ? -1 : 0} data-weg={Boolean(kind) && kind !== k.id} onClick={() => { setKind(kind === k.id ? null : k.id); setErr(""); }}>
                    <span className={s.bild}><Icon d={k.d} size={23} w={1.7} /></span><b>{t(`rs.${k.id}`)}</b><em>{t("rs.change")}</em>
                  </button>
                ))}
              </div>
              {kind && (
                <div className={s.mehr}>
                  <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={600} placeholder={t(kind === "sonst" ? "rs.noteMust" : "rs.note")} aria-label={t(kind === "sonst" ? "rs.noteMust" : "rs.note")} />
                  <input className={s.falle} tabIndex={-1} autoComplete="off" aria-hidden value={web} onChange={(e) => setWeb(e.target.value)} name="web" />
                  {photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <div className={s.foto}><img src={photo} alt="" /><button type="button" onClick={() => setPhoto("")}>{t("rs.photoOff")}</button></div>
                  ) : (
                    <label className={s.kamera}><Icon d="M14.500 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.500-3zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" size={26} /><span><b>{t("rs.photo")}</b><em>{t("rs.photoHint")}</em></span>
                      <input type="file" accept="image/*" capture="environment" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const x = await downscale(f).catch(() => ""); if (x) setPhoto(x); else setErr(t("rs.badPhoto")); }} /></label>
                  )}
                </div>
              )}
              {!kind && <p className={s.klein}>{t("rs.askSub", { company: d.company })}</p>}
            </section>
          </>
        )}
        {err && <p className={s.err} role="alert">{err}</p>}
        {!m && !kind && !probe && <a className={s.link} href={`stundello://raum/${code}`}>{t("rs.app")}</a>}
        {!kind && <p className={s.fuss}><a href="/">Stundello</a><a href="/datenschutz#raum-schild">{t("rs.privacy")}</a></p>}
      </div>
      {kind && !sent && <div className={s.unten}><button type="button" className={s.haupt} disabled={busy !== "" || (kind === "sonst" && !text.trim() && !photo)} onClick={() => void send()}>{t(busy === "send" ? "rs.sending" : "rs.send")}</button></div>}
    </main>
  );
}
