"use client";

/**
 * Kontrolle (Stefan, 15.12.2026): links die Objekte mit dem Ergebnis der
 * letzten Kontrolle, rechts Raum für Raum „Passt" oder „Nacharbeiten". Die Räume
 * kommen vom Objekt, in der Reihenfolge der Prioritäten. Was nacharbeiten heißt,
 * geht auf Wunsch gleich als Aufgabe an die Person, die zuletzt dort war.
 * Leitung sieht alle Objekte, Auftraggeber nur die eigenen (regelt die API).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import type { ConditionLevel, Inspection } from "@/lib/types";
import ObjectIcon from "./ObjectIcon";
import { EmptyState, SkeletonCard, SkeletonRows } from "./UiStates";

type SiteInfo = { id: string; name: string };
type Area = { label: string; ok?: boolean; condition?: ConditionLevel };
const LEVELS: ConditionLevel[] = ["leicht", "normal", "stark"];
const WEEK = 7 * 86_400_000;

/** Foto vor dem Senden verkleinern (höchstens 1280 px). */
function downscale(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = reject;
    img.src = url;
  });
}

const share = (i: Inspection) => Math.round((i.areas.filter((a) => a.done).length / Math.max(1, i.areas.length)) * 100);
const tone = (p: number) => (p >= 90 ? "#4698ef" : p >= 70 ? "#5ea5f1" : "#d4462b");

function Ring({ value, size, children }: { value: number; size: number; children?: React.ReactNode }) {
  const r = 44;
  const len = 2 * Math.PI * r;
  return (
    <span className="ko-ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r={r} />
        <circle cx="50" cy="50" r={r} className="is-on" style={{ stroke: tone(value), strokeDasharray: len, strokeDashoffset: len * (1 - value / 100) }} />
      </svg>
      <span>{children}</span>
    </span>
  );
}

export default function InspectionsView({ hideTitle = false }: { hideTitle?: boolean } = {}) {
  const { t, locale } = useT();
  const [list, setList] = useState<Inspection[]>([]);
  const [sites, setSites] = useState<SiteInfo[]>([]);
  const [role, setRole] = useState<"lead" | "client" | "none" | "denied" | null>(null);
  const [site, setSite] = useState("");
  const [areas, setAreas] = useState<Area[] | null>(null);
  const [extra, setExtra] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string>();
  const [follow, setFollow] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/inspections", { cache: "no-store" }).catch(() => null);
    if (r?.status === 403) return setRole("denied");
    const d = r?.ok ? await r.json() : {};
    setList(d.inspections || []);
    setSites(d.sites || []);
    setRole(d.noCompany ? "none" : d.isClient ? "client" : "lead");
  }, []);
  useEffect(() => void load(), [load]);

  const last = (name: string) => list.find((i) => i.site === name);
  const due = (name: string) => { const l = last(name); return !l || Date.now() - Date.parse(l.at) > WEEK; };
  // Fällige zuerst, sonst das, was am längsten her ist.
  const ordered = [...sites].sort((a, b) => (Date.parse(last(a.name)?.at || "") || 0) - (Date.parse(last(b.name)?.at || "") || 0));
  useEffect(() => {
    if (!site && ordered.length) setSite(ordered[0].name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sites, list]);

  useEffect(() => {
    if (!site) return;
    let on = true;
    setAreas(null);
    setNote("");
    setPhoto(undefined);
    void fetch(`/api/inspections?areas=${encodeURIComponent(site)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((d) => on && setAreas(((d?.areas as string[]) || []).map((label) => ({ label }))));
    return () => { on = false; };
  }, [site]);

  if (!role) return <div className="flex flex-col gap-4 py-2"><SkeletonCard /><SkeletonRows rows={2} /></div>;
  if (role === "denied" || role === "none" || !sites.length) return <EmptyState icon="kontrolle" title={t(role === "denied" ? "ko.denied" : role === "none" ? "ko.noCompany" : role === "client" ? "ko.noSite" : "ko.noSites")} />;

  const rows = areas || [];
  const judged = rows.filter((a) => a.ok !== undefined).length;
  const good = rows.filter((a) => a.ok).length;
  const bad = judged - good;
  const pct = rows.length ? Math.round((good / rows.length) * 100) : 0;
  const set = (i: number, patch: Partial<Area>) => { setMsg(null); setAreas(rows.map((a, x) => (x === i ? { ...a, ...patch } : a))); };
  const when = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short" });
  const past = list.filter((i) => i.site === site);
  const add = () => { if (extra.trim()) setAreas([...rows, { label: extra.trim() }]); setExtra(""); };

  async function save() {
    setBusy(true);
    setMsg(null);
    const r = await fetch("/api/inspections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ site, areas: rows.map((a) => ({ label: a.label, done: a.ok === true, condition: a.ok ? undefined : a.condition })), note: note.trim() || undefined, photo, followUp: role === "lead" && bad > 0 && follow }),
    }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setMsg({ ok: false, text: d.error || t("ko.failed") });
    setMsg({ ok: true, text: d.task ? t("ko.savedTask", { name: d.task.name }) : t("ko.saved") });
    setAreas(rows.map((a) => ({ label: a.label })));
    setNote("");
    setPhoto(undefined);
    await load();
  }

  return (
    <div>
      {!hideTitle && <h2 className="page-title mb-5">{t(role === "client" ? "ko.mine" : "section.inspections")}</h2>}
      <div className="ko">
        <ul className="ko-sites">
          {ordered.map((s) => {
            const l = last(s.name);
            return (
              <li key={s.id}>
                <button type="button" className={site === s.name ? "is-on" : ""} aria-pressed={site === s.name} onClick={() => { setMsg(null); setSite(s.name); }}>
                  <ObjectIcon name={s.name} size={48} />
                  <span><b>{s.name}</b>{due(s.name) ? <em>{t("ko.due")}</em> : t("ko.last", { date: when(l!.at) })}</span>
                  {l && <i style={{ color: tone(share(l)) }}>{share(l)} %</i>}
                </button>
              </li>
            );
          })}
        </ul>

        <section className="ko-stage" key={site}>
          <header>
            <Ring value={pct} size={112}><b>{judged}</b>/{rows.length}</Ring>
            <div>
              <h3 className="insp-h">{site}</h3>
              <p>{bad > 0 ? t(bad === 1 ? "ko.bad1" : "ko.badN", { n: bad }) : judged === rows.length && judged > 0 ? t("ko.allGood") : t("ko.lead")}</p>
            </div>
            {judged < rows.length && <button type="button" className="ko-all" onClick={() => { setMsg(null); setAreas(rows.map((a) => ({ ...a, ok: a.ok ?? true }))); }}>{t(judged ? "ko.restGood" : "ko.everything")}</button>}
          </header>

          {!areas ? <div className="ko-wait" /> : (
            <ul className="ko-areas">
              {rows.map((a, i) => (
                <li key={`${a.label}${i}`} className={a.ok === false ? "is-bad" : a.ok ? "is-ok" : ""} style={{ animationDelay: `${Math.min(i, 10) * 28}ms` }}>
                  <div>
                    <b>{a.label}</b>
                    <span className="ko-two" role="group" aria-label={a.label}>
                      <button type="button" aria-pressed={a.ok === true} aria-label={t("ko.good")} onClick={() => set(i, { ok: a.ok === true ? undefined : true, condition: undefined })}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></button>
                      <button type="button" aria-pressed={a.ok === false} aria-label={t("ko.redo")} onClick={() => set(i, { ok: a.ok === false ? undefined : false, condition: undefined })}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden><path d="M7 7l10 10M17 7L7 17" /></svg></button>
                    </span>
                  </div>
                  {a.ok === false && (
                    <p className="ko-levels">{LEVELS.map((c) => <button key={c} type="button" aria-pressed={a.condition === c} onClick={() => set(i, { condition: a.condition === c ? undefined : c })}>{t(`ko.c.${c}`)}</button>)}</p>
                  )}
                </li>
              ))}
              <li className="is-add"><input className="bg-transparent" value={extra} onChange={(e) => setExtra(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder={t("ko.addArea")} aria-label={t("ko.addArea")} maxLength={60} />{extra.trim() && <button type="button" onClick={add}>{t("ko.add")}</button>}</li>
            </ul>
          )}

          <div className="ko-note">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("ko.note")} aria-label={t("ko.note")} maxLength={500} rows={2} />
            <input ref={file} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setPhoto(await downscale(f).catch(() => undefined)); }} />
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <button type="button" className="is-pic" onClick={() => setPhoto(undefined)} aria-label={t("ko.photoOff")}><img src={photo} alt="" /></button>
            ) : (
              <button type="button" onClick={() => file.current?.click()} aria-label={t("ko.photo")}><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M9.2 4.5 7.9 6.4H5.5A3 3 0 0 0 2.5 9.4v7.6a3 3 0 0 0 3 3h13a3 3 0 0 0 3-3V9.4a3 3 0 0 0-3-3h-2.4l-1.3-1.9a2 2 0 0 0-1.6-.9h-2.4a2 2 0 0 0-1.6.9ZM12 17a4 4 0 1 1 0-8 4 4 0 0 1 0 8Z" /></svg></button>
            )}
          </div>
          {role === "lead" && bad > 0 && (
            <button type="button" role="switch" aria-checked={follow} className="ko-follow" onClick={() => setFollow(!follow)}>
              <span><b>{t("ko.follow")}</b>{t("ko.followSub")}</span><i aria-hidden />
            </button>
          )}
          {msg && <p className={msg.ok ? "ko-ok" : "sd-err"} role="status">{msg.text}</p>}
          <button type="button" className="ko-save" disabled={busy || !rows.length || judged < rows.length} onClick={() => void save()}>
            {judged < rows.length ? t(rows.length - judged === 1 ? "ko.left1" : "ko.leftN", { n: rows.length - judged }) : t("ko.save")}
          </button>

          {past.length > 0 && (
            <div className="ko-past">
              <h4>{t("ko.history")}</h4>
              <div className="ko-bars" aria-hidden>{[...past].slice(0, 14).reverse().map((i) => <i key={i.id} style={{ height: `${Math.max(8, share(i))}%`, background: tone(share(i)) }} />)}</div>
              <ul>
                {past.slice(0, 12).map((i) => {
                  const open = i.areas.filter((a) => !a.done);
                  return (
                    <li key={i.id}>
                      <details>
                        <summary>
                          <b style={{ color: tone(share(i)) }}>{share(i)} %</b>
                          <span>{new Date(i.at).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}<small>{i.byName.split(" ")[0]}{i.byRole === "client" ? `, ${t("ko.client")}` : ""}</small></span>
                        </summary>
                        <p>{open.length ? open.map((a) => `${a.label}${a.condition ? ` (${t(`ko.c.${a.condition}`).toLowerCase()})` : ""}`).join(", ") : t("ko.allGood")}</p>
                        {i.note && <p>{i.note}</p>}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {i.photo && <img src={i.photo} alt={t("ko.photoAlt", { site })} loading="lazy" />}
                      </details>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
