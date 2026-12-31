"use client";

/**
 * Geräte (neu Stefan, 15.12.2026): was steht wo, wie viele, wie bedient man es.
 * Die Leitung legt mit einem Foto an, Nello füllt Name, Marke und Anleitung aus.
 * Das Team liest die Anleitung und meldet Defekte mit Foto; zu jedem Defekt
 * schätzt Nello Reparatur und Neupreis mit Quellen aus dem Netz.
 */
import SubFilter from "./SubFilter";
import { useCallback, useEffect, useRef, useState } from "react";
import { DateInput } from "./TimeField";
import DeviceArt from "./DeviceArt";
import ObjectIcon from "./ObjectIcon";
import { VIDEO_MAX, VIDEO_TOO_BIG, uploadVideo } from "@/lib/video-upload";
import PageAction from "./PageAction";
import PageHero from "./PageHero";
import Sheet from "./Sheet";
import { EmptyState, ErrorNote, SkeletonRows } from "./UiStates";
import { useDetailLevel } from "@/lib/detail-nav";
import { DEVICE_GUIDES, deviceArt, deviceKnown, guideFor } from "@/lib/device-guides";
import { DEVICE_KINDS } from "@/lib/devices";
import { downscale } from "@/lib/photo";
import { LOAN_BACK, type Device, type DeviceDefect, type DeviceDueState, type DeviceLoan, type JobSite } from "@/lib/types";

type Row = Device & { due: DeviceDueState };
type Form = { name: string; kind: string; siteId: string; maintenanceDate: string; note: string; count: number; brand: string; model: string; steps: string; care: string; safety: string; manualUrl: string; photo: string };
const EMPTY: Form = { name: "", kind: "Staubsauger", siteId: "", maintenanceDate: "", note: "", count: 1, brand: "", model: "", steps: "", care: "", safety: "", manualUrl: "", photo: "" };

const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("de-DE", { day: "numeric", month: "short" });
const open = (d: Device) => (d.defects || []).filter((x) => !x.doneAt);
async function send(url: string, method: string, body: unknown) {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const d = r ? await r.json().catch(() => ({})) : {};
  return { ok: Boolean(r?.ok), d, error: r?.ok ? "" : (d.error as string) || "Das hat nicht geklappt." };
}

export default function DevicesView() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [sites, setSites] = useState<JobSite[]>([]);
  const [lead, setLead] = useState(false);
  const [hasCompany, setHasCompany] = useState(true);
  const [site, setSite] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<{ id?: string; f: Form } | null>(null);
  const [quick, setQuick] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/devices", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return setRows([]);
    const d = await res.json();
    setRows(d.devices || []);
    setSites(d.company?.sites || []);
    setHasCompany(Boolean(d.company));
    setLead(d.me?.role === "lead");
  }, []);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    const id = sessionStorage.getItem("schifta:device");
    if (id) { sessionStorage.removeItem("schifta:device"); setOpenId(id); }
  }, []);
  const detail = rows?.find((r) => r.id === openId) || null;
  useDetailLevel(Boolean(detail), () => setOpenId(null));

  if (!hasCompany && rows) return <EmptyState icon="geraet" title="Noch keine Firma. Geräte gehören zu deiner Firma." />;

  const edit = (d?: Row) =>
    setForm(d
      ? { id: d.id, f: { name: d.name, kind: d.kind, siteId: d.siteId || "", maintenanceDate: d.maintenanceDate || "", note: d.note || "", count: d.count || 1, brand: d.brand || "", model: d.model || "", steps: (d.steps || []).join("\n"), care: (d.care || []).join("\n"), safety: d.safety || "", manualUrl: d.manualUrl || "", photo: "" } }
      : { f: { ...EMPTY, siteId: sites.find((s) => s.name === site)?.id || "" } });

  const names = [...new Set((rows || []).map((d) => d.siteName).filter((x): x is string => Boolean(x)))];
  const list = (rows || []).filter((d) => !site || d.siteName === site);
  const broken = (rows || []).filter((d) => open(d).length).length;
  const due = (rows || []).filter((d) => d.due === "faellig").length;

  return (
    <div>
      {lead && !detail && Boolean(rows?.length) && <PageAction onClick={() => edit()} icon="plus">Gerät</PageAction>}
      {rows === null && <SkeletonRows rows={3} />}
      {detail ? (
        <Detail d={detail} lead={lead} sites={sites} onEdit={() => edit(detail)} onChange={load} onGone={() => { setOpenId(null); void load(); }} />
      ) : rows && rows.length === 0 ? (
        <PageHero icon="wischmop" title={lead ? "Das erste Gerät" : "Noch keine Geräte"} text={lead ? "Ein Foto reicht. Dein Team sieht dann vor Ort, was da ist und wie man es bedient." : "Für deine Objekte ist noch nichts hinterlegt."}>
          {lead ? <button type="button" onClick={() => edit()}>Gerät anlegen</button> : <button type="button" onClick={() => setQuick(true)}>Defekt melden</button>}
        </PageHero>
      ) : (
        rows && (
          <>
            {(broken > 0 || due > 0) && (
              <p className="dv-sum">{[broken ? `${broken} ${broken === 1 ? "Gerät ist" : "Geräte sind"} defekt` : "", due ? `${due} ${due === 1 ? "Wartung ist" : "Wartungen sind"} fällig` : ""].filter(Boolean).join(", ")}.</p>
            )}
            <SubFilter label="Objekt" value={site} options={[{ id: "", label: "Alle" }, ...names.map((n) => ({ id: n, label: n }))]} onPick={setSite} />
            <ul className="dv-grid">
              {list.map((d) => {
                const bad = open(d).length > 0;
                return (
                  <li key={d.id}>
                    <button type="button" className="dv" onClick={() => setOpenId(d.id)}>
                      <span className="dv-pic">
                        <DeviceArt kind={d.kind} name={d.name} photo={d.photoUrl} />
                        {(d.count || 1) > 1 && <em>{d.count} Stück</em>}
                        {bad || d.due !== "ok" ? <i className={bad || d.due === "faellig" ? "is-bad" : ""}>{bad ? "Defekt" : d.due === "faellig" ? "Wartung fällig" : "Wartung bald"}</i> : d.loan ? <i>bis {day(d.loan.until)}</i> : null}
                      </span>
                      <span className="dv-chip"><span><b>{d.name}</b><small>{d.loan?.siteName || d.siteName || [d.brand, d.model].filter(Boolean).join(" ") || d.kind}</small></span></span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <button type="button" className="dv-quick" onClick={() => setQuick(true)}>Anderes Gerät melden</button>
          </>
        )
      )}
      <Sheet open={quick} onClose={() => setQuick(false)} label="Defekt melden">
        <ReportForm d={null} site={site} onSent={() => { setQuick(false); void load(); }} />
      </Sheet>
      <Sheet open={Boolean(form)} onClose={() => setForm(null)} label="Gerät" size="lg">
        {form && <DeviceForm key={form.id || "neu"} id={form.id} start={form.f} sites={sites} hasPhoto={Boolean(form.id && detail?.photoUrl)} onSaved={(id) => { setForm(null); setOpenId(id); void load(); }} />}
      </Sheet>
    </div>
  );
}

function Detail({ d, lead, sites, onEdit, onChange, onGone }: { d: Row; lead: boolean; sites: JobSite[]; onEdit: () => void; onChange: () => void; onGone: () => void }) {
  const [report, setReport] = useState(false);
  const [lend, setLend] = useState(false);
  const today = iso(new Date());
  const late = Boolean(d.loan && d.loan.until < today);
  const tpl = !d.steps?.length ? guideFor(d.kind) : null;
  const steps = d.steps?.length ? d.steps : tpl?.steps || [];
  const care = d.care?.length ? d.care : tpl?.care || [];
  const safety = d.safety || tpl?.safety;
  const defects = d.defects || [];
  return (
    <div className="dv-de">
      <section className="dv-head">
        <Stage d={d} />
        <div className="min-w-0">
          <h2>{d.name}</h2>
          <p>{[[d.brand, d.model].filter(Boolean).join(" "), d.kind].filter(Boolean).join(", ")}</p>
          <dl>
            <div><dt>Anzahl</dt><dd>{d.count || 1}</dd></div>
            {d.siteName && d.loan && <div><dt>Objekt</dt><dd>{d.siteName}</dd></div>}
            {d.maintenanceDate && <div><dt>Wartung</dt><dd className={d.due === "faellig" ? "text-danger" : ""}>{day(d.maintenanceDate)}</dd></div>}
            {d.note && <div><dt>Notiz</dt><dd>{d.note}</dd></div>}
          </dl>
          <div className="dv-acts">
            <button type="button" className={d.loan ? "" : "is-main"} onClick={() => setReport(true)}>Defekt melden</button>
            {!d.loan && <button type="button" onClick={() => setLend(true)}>Ausleihen</button>}
            {lead && <button type="button" onClick={onEdit}>Ändern</button>}
            {lead && <button type="button" className="is-quiet" onClick={async () => { if (!window.confirm(`„${d.name}“ entfernen?`)) return; await send("/api/devices", "PATCH", { action: "delete", id: d.id }); onGone(); }}>Entfernen</button>}
          </div>
        </div>
      </section>

      {d.loan && (
        <section className={`dv-loan ${late ? "is-late" : ""}`}>
          <ObjectIcon name={d.loan.siteName} size={54} mark />
          <div className="min-w-0 flex-1">
            <h3>{late ? "Sollte schon zurück sein" : `Wieder da am ${longDay(d.loan.until)}`}</h3>
            <p>Gerade in {d.loan.siteName}, seit {day(d.loan.from)} bei {d.loan.byName.split(" ")[0]}. {LOAN_BACK[d.loan.back]}.{d.loan.note ? ` ${d.loan.note}` : ""}</p>
          </div>
          <div className="dv-acts">
            <button type="button" className="is-main" onClick={async () => { await send("/api/devices", "PATCH", { action: "loanReturn", id: d.id }); onChange(); }}>Ist zurück</button>
            <button type="button" onClick={() => setLend(true)}>Verlängern</button>
          </div>
        </section>
      )}

      {defects.length > 0 && (
        <>
          <h3 className="pg-h">Gemeldet</h3>
          <ul className="dv-defects">{defects.map((x) => <Defect key={x.id} d={d} x={x} lead={lead} onChange={onChange} />)}</ul>
        </>
      )}

      {steps.length > 0 && (
        <>
          <h3 className="pg-h">So geht es</h3>
          <ol className="dv-steps">{steps.map((s, i) => <li key={i}><b>{i + 1}</b><span>{s}</span></li>)}</ol>
          {safety && <p className="dv-safe">{safety}</p>}
        </>
      )}
      {care.length > 0 && (
        <>
          <h3 className="pg-h">Pflege</h3>
          <ul className="wi-days">{care.map((c) => <li key={c}><b>{c}</b></li>)}</ul>
        </>
      )}
      {d.manualUrl && <p className="mt-5"><a href={d.manualUrl} target="_blank" rel="noreferrer" className="text-[16px] font-semibold text-link">Anleitung des Herstellers öffnen</a></p>}

      {Boolean(d.loans?.length) && (
        <>
          <h3 className="pg-h">Unterwegs gewesen</h3>
          <ul className="wi-days">{d.loans!.slice(0, 6).map((l) => <li key={l.id}><b>{l.siteName}</b><span>{day(l.from)} bis {day((l.returnedAt || l.until).slice(0, 10))}, {l.byName.split(" ")[0]}</span></li>)}</ul>
        </>
      )}

      <Sheet open={lend} onClose={() => setLend(false)} label="Ausleihen">
        <LoanForm d={d} sites={sites} onDone={() => { setLend(false); onChange(); }} />
      </Sheet>
      <Sheet open={report} onClose={() => setReport(false)} label="Defekt melden">
        <ReportForm d={d} onSent={() => { setReport(false); onChange(); }} />
      </Sheet>
    </div>
  );
}

/** Das Gerät groß, darunter wo es steht und wer es hat. Gibt es ein eigenes Foto, steht es klein in der Ecke; ein Tipp tauscht beide. */
function Stage({ d }: { d: Row }) {
  const [real, setReal] = useState(false);
  const known = deviceKnown(d.kind, d.name);
  const at = d.loan?.siteName || d.siteName;
  return (
    <div className="dv-stage">
      <div className="dv-pic is-big">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {real && d.photoUrl ? <img src={d.photoUrl} alt={d.name} className="dv-foto" /> : <DeviceArt kind={d.kind} name={d.name} photo={d.photoUrl} />}
        {known && d.photoUrl && (
          <button type="button" className="dv-thumb press" aria-label={real ? "3D-Bild zeigen" : "Dein Foto zeigen"} onClick={() => setReal(!real)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {real ? <DeviceArt kind={d.kind} name={d.name} /> : <img src={d.photoUrl} alt="" className="dv-foto" />}
          </button>
        )}
      </div>
      {at && (
        <div className="dv-chip"><ObjectIcon name={at} size={38} mark /><span><b>{at}</b><small>{d.loan ? `${d.loan.byName.split(" ")[0]}, bis ${day(d.loan.until)}` : [d.brand, d.model].filter(Boolean).join(" ") || d.kind}</small></span></div>
      )}
    </div>
  );
}

const iso = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(d);
const longDay = (s: string) => new Date(`${s}T12:00:00`).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "short" });

function LoanForm({ d, sites, onDone }: { d: Row; sites: JobSite[]; onDone: () => void }) {
  const [siteId, setSiteId] = useState(d.loan?.siteId || "");
  const [until, setUntil] = useState(d.loan?.until || "");
  const [back, setBack] = useState<DeviceLoan["back"]>(d.loan?.back || "abholen");
  const [note, setNote] = useState(d.loan?.note || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const plus = (n: number) => { const x = new Date(); x.setDate(x.getDate() + n); return iso(x); };
  return (
    <div className="dv-f">
      <h2>{d.loan ? "Länger ausleihen" : "Wohin geht es?"}</h2>
      <p>{d.name}</p>
      <ul className="wk-sites">
        {sites.filter((s) => s.id !== d.siteId).map((s) => (
          <li key={s.id}><button type="button" aria-pressed={siteId === s.id} onClick={() => setSiteId(s.id)}><ObjectIcon name={s.name} size={42} mark /><span className="min-w-0 flex-1"><b>{s.name}</b><span>{s.city || s.address || ""}</span></span></button></li>
        ))}
      </ul>
      <p className="wk-to">Bis wann?</p>
      <div className="dv-kinds">
        {([["Heute", 0], ["Morgen", 1], ["3 Tage", 3], ["1 Woche", 7]] as const).map(([l, n]) => <button key={l} type="button" role="radio" aria-checked={until === plus(n)} onClick={() => setUntil(plus(n))}>{l}</button>)}
      </div>
      <DateInput value={until} onChange={(e) => setUntil(e.target.value)} className="dv-date" aria-label="Bis wann" />
      <p className="wk-to">Wie kommt es zurück?</p>
      <div className="dv-kinds">{(Object.keys(LOAN_BACK) as DeviceLoan["back"][]).map((k) => <button key={k} type="button" role="radio" aria-checked={back === k} onClick={() => setBack(k)}>{LOAN_BACK[k]}</button>)}</div>
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Wo steht es genau, wer hat den Schlüssel?" aria-label="Notiz" />
      {err && <ErrorNote>{err}</ErrorNote>}
      <button type="button" className="wk-go" disabled={busy || !siteId || !until} onClick={async () => { setBusy(true); const r = await send("/api/devices", "PATCH", { action: "loan", id: d.id, siteId, until, back, note, from: d.loan?.from }); setBusy(false); if (r.ok) onDone(); else setErr(r.error); }}>Eintragen</button>
    </div>
  );
}

const span = (a: number | undefined, b: number | undefined, cur: string) => {
  const f = (n: number) => n.toLocaleString("de-DE");
  if (a === undefined && b === undefined) return "nicht gefunden";
  const u = cur === "CHF" ? "CHF" : "€";
  return a !== undefined && b !== undefined && a !== b ? `${f(a)} bis ${f(b)} ${u}` : `${f((a ?? b)!)} ${u}`;
};

function Defect({ d, x, lead, onChange }: { d: Row; x: DeviceDefect; lead: boolean; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const e = x.estimate;
  return (
    <li className={x.doneAt ? "is-done" : ""}>
      <div className="dv-dt">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {x.photoUrl && <img src={x.photoUrl} alt="Foto vom Defekt" />}
        <div className="min-w-0 flex-1">
          <b>{x.text}</b>
          <span>{x.byName.split(" ")[0]}, {day(x.at)}{x.doneAt ? `, repariert am ${day(x.doneAt)}` : ""}</span>
        </div>
      </div>
      {x.video && <video className="dv-video" controls playsInline preload="metadata" src={`/api/devices/video?id=${encodeURIComponent(x.video.id)}`} aria-label="Video vom Defekt" />}
      {e && (
        <div className="dv-est">
          {e.cause && <p>{e.cause}</p>}
          <div>
            <span className={e.advice === "reparieren" ? "is-best" : ""}><small>Reparieren</small><b>{span(e.repairFrom, e.repairTo, e.currency)}</b></span>
            <span className={e.advice === "ersetzen" ? "is-best" : ""}><small>Neu kaufen</small><b>{span(e.newFrom, e.newTo, e.currency)}</b></span>
          </div>
          {e.why && <p>{e.why}</p>}
          <p className="dv-src">Schätzung von Nello, {day(e.at)}. {e.sources.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.title}</a>)}</p>
        </div>
      )}
      {lead && !x.doneAt && (
        <div className="dv-acts">
          <button type="button" disabled={busy} onClick={async () => { setBusy(true); setErr(""); const r = await send("/api/devices/ai", "POST", { action: "estimate", id: d.id, defectId: x.id }); setBusy(false); if (r.ok) onChange(); else setErr(r.error); }}>
            {busy ? "Nello sucht Preise …" : e ? "Neu schätzen" : "Kosten schätzen"}
          </button>
          <button type="button" onClick={async () => { await send("/api/devices", "PATCH", { action: "defectDone", id: d.id, defectId: x.id }); onChange(); }}>Ist repariert</button>
        </div>
      )}
      {err && <p className="rg-hint">{err}</p>}
    </li>
  );
}

function PhotoPick({ src, onPick, label }: { src: string; onPick: (dataUrl: string) => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={`dv-cam ${src ? "has-img" : ""}`} onClick={() => ref.current?.click()}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src ? <img src={src} alt="" /> : <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.4-2h6.2l1.4 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" /><circle cx="12" cy="12.8" r="3.2" /></svg>}
        <span>{src ? "Anderes Foto" : label}</span>
      </button>
      <input ref={ref} type="file" accept="image/*" className="sr-only" aria-label={label} onChange={async (e) => { const f = e.target.files?.[0]; if (f) onPick(await downscale(f).catch(() => "")); e.target.value = ""; }} />
    </>
  );
}

/** Fotografieren, die Linie läuft über das Bild, dann steht das erkannte Gerät als 3D-Bild da und das Foto klein in der Ecke. */
function Scan({ src, kind, name, reading, onPick, label }: { src: string; kind: string; name: string; reading: boolean; onPick: (dataUrl: string) => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const foto = Boolean(src) && (reading || !deviceKnown(kind, name));
  return (
    <div className="dv-scan">
      <div className="dv-pic is-big" key={foto ? "foto" : deviceArt(kind, name)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {foto ? <img src={src} alt="" className="dv-foto" /> : <DeviceArt kind={kind} name={name} />}
        {reading && <u aria-hidden />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src && !foto && <span className="dv-thumb"><img src={src} alt="Dein Foto" className="dv-foto" /></span>}
      </div>
      <button type="button" className="press" disabled={reading} onClick={() => ref.current?.click()}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /></svg>
        {reading ? "Wird erkannt" : src ? "Neu scannen" : label}
      </button>
      <input ref={ref} type="file" accept="image/*" className="sr-only" aria-label={label} onChange={async (e) => { const x = e.target.files?.[0]; if (x) onPick(await downscale(x).catch(() => "")); e.target.value = ""; }} />
    </div>
  );
}

function ReportForm({ d, site, onSent }: { d: Row | null; site?: string; onSent: () => void }) {
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState("");
  const [video, setVideo] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [pct, setPct] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const vref = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const pick = (f: File | undefined) => {
    if (!f) return;
    if (f.size > VIDEO_MAX) { setErr(VIDEO_TOO_BIG); return; }
    setErr(""); setVideo(f); setPreview(URL.createObjectURL(f));
  };
  const go = async () => {
    setBusy(true); setErr(""); setPct(0);
    let videoId: string | undefined;
    if (video) {
      const up = await uploadVideo(video, "device", setPct);
      if (!up.id) { setBusy(false); setErr(up.error || "Das Video ist nicht angekommen."); return; }
      videoId = up.id;
    }
    const r = d
      ? await send("/api/devices", "PATCH", { action: "defect", id: d.id, text, photo: photo || undefined, videoId })
      : await send("/api/devices", "POST", { action: "defectNew", name, siteName: site || undefined, text, photo: photo || undefined, videoId });
    setBusy(false);
    if (r.ok) onSent(); else setErr(r.error);
  };
  return (
    <div className="dv-f">
      <h2>Was ist kaputt?</h2>
      {d ? <p>{d.name}{d.siteName ? `, ${d.siteName}` : ""}</p> : <input className="dv-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Welches Gerät? (z. B. Staubsauger)" aria-label="Welches Gerät?" />}
      {preview ? (
        <div className="dv-vid">
          <video src={preview} controls playsInline preload="metadata" aria-label="Dein Video" />
          <button type="button" onClick={() => { setVideo(null); setPreview(""); }} disabled={busy}>Video entfernen</button>
        </div>
      ) : (
        <button type="button" className="dv-cam dv-cam-video" onClick={() => vref.current?.click()}>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="6.5" width="12.5" height="11" rx="2.5" /><path d="m15.5 10.5 5-2.5v8l-5-2.5" /></svg>
          <span>Video aufnehmen</span>
          <small>So sieht die Leitung sofort, was los ist</small>
        </button>
      )}
      <input ref={vref} type="file" accept="video/*" capture="environment" className="sr-only" aria-label="Video aufnehmen" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      <PhotoPick src={photo} onPick={setPhoto} label="Oder Foto aufnehmen" />
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="Zum Beispiel: geht an, saugt aber nicht mehr" aria-label="Was ist kaputt?" />
      {err && <ErrorNote>{err}</ErrorNote>}
      <button type="button" className="wk-go" disabled={busy || (!d && !name.trim()) || (!text.trim() && !photo && !video)} onClick={go}>{busy ? (video && pct < 1 ? `Video wird gesendet ${Math.round(pct * 100)} %` : "Wird gesendet …") : "An die Leitung melden"}</button>
    </div>
  );
}

function DeviceForm({ id, start, sites, hasPhoto, onSaved }: { id?: string; start: Form; sites: JobSite[]; hasPhoto: boolean; onSaved: (id: string) => void }) {
  const [f, setF] = useState(start);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const set = (p: Partial<Form>) => setF((cur) => ({ ...cur, ...p }));

  async function read(photo: string) {
    if (!photo) return setErr("Das Foto ließ sich nicht öffnen.");
    set({ photo });
    setErr("");
    setBusy("read");
    const r = await send("/api/devices/ai", "POST", { action: "read", photo });
    setBusy("");
    // Ohne Plus oder Modell bleibt das Foto, der Rest von Hand.
    if (!r.ok) return setErr(r.error);
    set({ name: r.d.name || f.name, kind: r.d.kind || f.kind, brand: r.d.brand || "", model: r.d.model || "", steps: (r.d.steps || []).join("\n") || f.steps, care: (r.d.care || []).join("\n") || f.care, safety: r.d.safety || f.safety });
  }
  function template() {
    const g = guideFor(f.kind) || DEVICE_GUIDES[0];
    set({ steps: g.steps.join("\n"), care: g.care.join("\n"), safety: g.safety });
  }
  async function save() {
    setBusy("save");
    setErr("");
    const body = { ...f, steps: lines(f.steps), care: lines(f.care), photo: f.photo || undefined, siteId: f.siteId || undefined, maintenanceDate: f.maintenanceDate || undefined };
    const r = id ? await send("/api/devices", "PATCH", { action: "update", id, ...body }) : await send("/api/devices", "POST", body);
    setBusy("");
    if (r.ok) onSaved(r.d.device.id);
    else setErr(r.error);
  }
  return (
    <div className="dv-f">
      <h2>{id ? "Gerät ändern" : "Neues Gerät"}</h2>
      <Scan src={f.photo} kind={f.kind} name={f.name} reading={busy === "read"} onPick={(p) => void read(p)} label={hasPhoto ? "Neu scannen" : "Gerät scannen"} />
      <input value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="Name, zum Beispiel Sauger im Keller" aria-label="Name" />
      <div className="dv-kinds" role="radiogroup" aria-label="Art">
        {[...new Set([...DEVICE_KINDS, f.kind])].map((k) => <button key={k} type="button" role="radio" aria-checked={f.kind === k} onClick={() => set({ kind: k })}>{k}</button>)}
      </div>
      <div className="dv-2">
        <input value={f.brand} onChange={(e) => set({ brand: e.target.value })} placeholder="Marke" aria-label="Marke" />
        <input value={f.model} onChange={(e) => set({ model: e.target.value })} placeholder="Modell" aria-label="Modell" />
      </div>
      <div className="dv-2">
        <label className="dv-row">Anzahl
          <span className="dv-step"><button type="button" aria-label="Weniger" onClick={() => set({ count: Math.max(1, f.count - 1) })}>−</button><b>{f.count}</b><button type="button" aria-label="Mehr" onClick={() => set({ count: Math.min(500, f.count + 1) })}>+</button></span>
        </label>
        <select value={f.siteId} onChange={(e) => set({ siteId: e.target.value })} aria-label="Objekt">
          <option value="">Kein Objekt</option>
          {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      <label className="dv-l">Nächste Wartung<DateInput value={f.maintenanceDate} onChange={(e) => set({ maintenanceDate: e.target.value })} className="dv-date" /></label>
      <label className="dv-l">Anleitung, ein Schritt pro Zeile<textarea rows={5} value={f.steps} onChange={(e) => set({ steps: e.target.value })} /></label>
      {!f.steps.trim() && <button type="button" className="dv-tpl" onClick={template}>Vorlage für {f.kind} einsetzen</button>}
      <label className="dv-l">Pflege, ein Punkt pro Zeile<textarea rows={3} value={f.care} onChange={(e) => set({ care: e.target.value })} /></label>
      <input value={f.safety} onChange={(e) => set({ safety: e.target.value })} placeholder="Warnung" aria-label="Warnung" />
      <input value={f.manualUrl} onChange={(e) => set({ manualUrl: e.target.value })} placeholder="Link zur Anleitung des Herstellers" aria-label="Link zur Anleitung" inputMode="url" />
      <input value={f.note} onChange={(e) => set({ note: e.target.value })} placeholder="Notiz, zum Beispiel wo es steht" aria-label="Notiz" />
      {err && <ErrorNote>{err}</ErrorNote>}
      <button type="button" className="wk-go" disabled={Boolean(busy) || !f.name.trim()} onClick={() => void save()}>{busy === "save" ? "Wird gespeichert …" : "Speichern"}</button>
    </div>
  );
}
