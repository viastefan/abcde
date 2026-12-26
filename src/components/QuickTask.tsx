"use client";

import { useEffect, useMemo, useState } from "react";
import Sheet from "./Sheet";
import ObjectIcon from "./ObjectIcon";
import { suggestTaskIcon } from "@/lib/taskicons";
import { useT } from "@/lib/i18n/client";

/**
 * Neue Aufgabe, neu gebaut (13.12.2026, Stefan: „neue Aufgaben anders
 * ausbauen"): ein Satz, was zu tun ist, dann nur noch Tippen — Objekt,
 * Person, Tag, Uhrzeit und Bereiche als Chips. Unten steht in einem
 * Satz, was angelegt wird, und die eine Taste sagt, an wen es geht.
 * Öffnet überall über das Ereignis QUICK_TASK_EVENT (Plus-Menü,
 * Aufgaben-Container im Dashboard, Aufgabenliste).
 */
export const QUICK_TASK_EVENT = "schifta:quick-task";

const QUICK_AREAS = ["Boden", "Klo", "Waschbecken", "Küche", "Fenster", "Spiegel", "Müll", "Staub", "Treppe", "Dusche"];

type Member = { name: string; email: string; memberRole?: string };

function ymd(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const first = (name: string) => name.trim().split(/\s+/)[0] || name;

function Chev() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden className="ntr-chev">
      <path d="M4 5.5 7 8.5 10 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function QuickTaskHost() {
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState<{ siteName?: string; forEmail?: string; title?: string }>({});
  useEffect(() => {
    const on = (e: Event) => {
      setPreset(((e as CustomEvent).detail as { siteName?: string; forEmail?: string; title?: string }) || {});
      setOpen(true);
    };
    window.addEventListener(QUICK_TASK_EVENT, on);
    return () => window.removeEventListener(QUICK_TASK_EVENT, on);
  }, []);
  return <QuickTaskSheet open={open} onClose={() => setOpen(false)} presetSite={preset.siteName} presetEmail={preset.forEmail} presetTitle={preset.title} />;
}

function QuickTaskSheet({ open, onClose, presetSite, presetEmail, presetTitle }: { open: boolean; onClose: () => void; presetSite?: string; presetEmail?: string; presetTitle?: string }) {
  const { t: tr } = useT();
  /** Schnell-Bereiche: Anzeige in der eigenen Sprache, Symbol aus dem deutschen Wort. */
  const quickAreas = QUICK_AREAS.map((k) => tr(`qt.area.${k}`));
  const iconLabel = (label: string) => QUICK_AREAS.find((k) => tr(`qt.area.${k}`) === label) || label;
  const [me, setMe] = useState<{ email: string; name: string } | null>(null);
  const [isLead, setIsLead] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [sites, setSites] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [site, setSite] = useState("");
  const [forEmail, setForEmail] = useState("");
  const [day, setDay] = useState(0);
  const [due, setDue] = useState("");
  const [areas, setAreas] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [note, setNote] = useState("");
  /** Abgeben geht nur mit Foto (Stefan, 26.12.2026, 22:48). */
  const [proof, setProof] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle(presetTitle || "");
    setSite(presetSite || "");
    setDay(0);
    setDue("");
    setAreas([]);
    setCustom("");
    setNote("");
    setNoteOpen(false);
    setError("");
    setDone(null);
    void (async () => {
      const [cr, pr] = await Promise.all([
        fetch("/api/company", { cache: "no-store" }).catch(() => null),
        fetch("/api/profile", { cache: "no-store" }).catch(() => null),
      ]);
      const c = cr?.ok ? await cr.json().catch(() => null) : null;
      const p = pr?.ok ? await pr.json().catch(() => null) : null;
      const myEmail = String(p?.me?.email || "").toLowerCase();
      const myName = String(p?.me?.name || tr("qt.me"));
      setMe({ email: myEmail, name: myName });
      setIsLead(Boolean(c?.isOwner));
      const list: Member[] = (c?.members || []).filter((m: Member) => (m.memberRole || "worker") !== "client");
      if (c?.isOwner && myEmail && !list.some((m) => m.email.toLowerCase() === myEmail)) list.push({ name: myName, email: myEmail });
      setMembers(list);
      setSites(((c?.company?.sites || []) as { name: string }[]).map((s) => s.name));
      setForEmail(presetEmail && list.some((m) => m.email === presetEmail) ? presetEmail : c?.isOwner && list[0] ? list[0].email : myEmail);
    })();
  }, [open, presetSite, presetEmail, presetTitle]);

  const target = members.find((m) => m.email === forEmail);
  const forOther = isLead && target && target.email !== me?.email;
  const chosenAreas = areas.length ? areas : title.trim() ? [title.trim()] : [];
  const dayWord = day === 0 ? tr("qt.today") : day === 1 ? tr("qt.tomorrow") : tr("qt.dayAfter");
  const summary = useMemo(() => {
    if (!title.trim()) return "";
    const parts = [
      `„${title.trim()}"`,
      site ? tr("qt.inSite", { site }) : "",
      `${dayWord}${due ? ` ${tr("qt.byTime", { time: due })}` : ""}`,
      forOther ? tr("qt.forName", { name: first(target!.name) }) : "",
    ].filter(Boolean);
    return `${parts.join(", ")}. ${chosenAreas.length === 1 ? tr("qt.oneArea") : tr("qt.nAreas", { n: chosenAreas.length })}`;
  }, [title, site, dayWord, due, forOther, target, chosenAreas.length]);

  function toggleArea(a: string) {
    setAreas((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  }
  function addCustom() {
    const v = custom.trim();
    if (!v) return;
    if (!areas.includes(v)) setAreas((p) => [...p, v]);
    setCustom("");
  }

  async function create() {
    if (!title.trim() || busy) return;
    setBusy(true);
    setError("");
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        forEmail: isLead ? forEmail : me?.email,
        date: ymd(day),
        dueTime: due || undefined,
        note: note.trim() || undefined,
        siteName: site || undefined,
        needsPhoto: proof || undefined,
        areas: chosenAreas.map((label) => ({ label, icon: suggestTaskIcon(iconLabel(label)) })),
      }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const d = res ? await res.json().catch(() => ({})) : {};
      setError(d.error || tr("qt.failed"));
      return;
    }
    window.dispatchEvent(new Event("schifta:tasks-changed"));
    setDone(forOther ? tr(day === 0 ? "qt.doneOtherNow" : "qt.doneOther", { name: first(target!.name), when: dayWord }) : tr("qt.doneMine"));
  }

  const times = ["", "09:00", "12:00", "15:00", "18:00"];

  return (
    <Sheet open={open} onClose={onClose} label={tr("plus.task")}>
      {done ? (
        <div className="qt-done">
          <span className="qt-check" aria-hidden>
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          </span>
          <h2 className="mt-4 text-[24px] font-extrabold">{tr("qt.created")}</h2>
          <p className="mt-1.5 text-[16px] font-semibold text-soft">{done}</p>
          <div className="mt-6 flex w-full flex-col gap-2">
            <button type="button" onClick={onClose} className="h-11 w-full rounded-full bg-ink text-[15px] font-bold text-paper">
              {tr("qt.done")}
            </button>
            <button
              type="button"
              onClick={() => {
                setTitle("");
                setAreas([]);
                setNote("");
                setDone(null);
              }}
              className="h-11 w-full rounded-full text-[15px] font-bold text-soft"
            >
              {tr("qt.another")}
            </button>
          </div>
        </div>
      ) : (
        <div className="qt">
          <h2 className="pcs-h">
            {tr("plus.task")}<span className="pcs-h2">{tr("qt.lead")}</span>
          </h2>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={tr("qt.whatToDo")}
            aria-label={tr("qt.whatToDo")}
            maxLength={120}
            className="qt-title"
          />

          {/* Übersicht statt Kapsel-Wüste (Stefan, 13.12.2026, 18:40 Uhr):
              Objekt, Person, Tag und Uhrzeit stehen als ruhige Zeilen mit
              Frage links und Antwort rechts — jede öffnet die Auswahl des
              Geräts. Nur die Bereiche bleiben Kapseln (Mehrfach-Auswahl). */}
          <div className="ntr qt-rows">
            {sites.length > 0 && (
              <label className="ntr-row">
                <span className="ntr-k">{tr("nachtrag.site")}</span>
                <span className={`ntr-v qt-val ${site ? "" : "is-ph"}`}>
                  {site ? (
                    <>
                      <ObjectIcon name={site} size={20} bare />
                      {site}
                    </>
                  ) : (
                    "–"
                  )}
                </span>
                <Chev />
                <select className="ntr-sel" value={site} onChange={(e) => setSite(e.target.value)} aria-label={tr("nachtrag.site")}>
                  <option value="">–</option>
                  {sites.map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </label>
            )}
            {isLead && members.length > 0 && (
              <label className="ntr-row">
                <span className="ntr-k">{tr("qt.forWhom")}</span>
                <span className="ntr-v qt-val">
                  <span className="qt-av" aria-hidden>{first(target?.name || me?.name || "").slice(0, 1).toUpperCase()}</span>
                  {target && target.email !== me?.email ? first(target.name) : tr("qt.me")}
                </span>
                <Chev />
                <select className="ntr-sel" value={forEmail} onChange={(e) => setForEmail(e.target.value)} aria-label={tr("qt.forWhom")}>
                  {members.map((m) => (
                    <option key={m.email} value={m.email}>{m.email === me?.email ? tr("qt.me") : m.name}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="ntr-row">
              <span className="ntr-k">{tr("qt.when")}</span>
              <span className="ntr-v">{[tr("common.today"), tr("common.tomorrow"), tr("qt.dayAfterCap")][day]}</span>
              <Chev />
              <select className="ntr-sel" value={day} onChange={(e) => setDay(Number(e.target.value))} aria-label={tr("qt.when")}>
                {[tr("common.today"), tr("common.tomorrow"), tr("qt.dayAfterCap")].map((w, i) => (
                  <option key={w} value={i}>{w}</option>
                ))}
              </select>
            </label>
            <label className="ntr-row">
              <span className="ntr-k">{tr("qt.untilWhen")}</span>
              <span className={`ntr-v ${due ? "" : "is-ph"}`}>{due ? tr("qt.untilT", { time: due }) : tr("qt.noTime")}</span>
              <Chev />
              <select className="ntr-sel" value={due} onChange={(e) => setDue(e.target.value)} aria-label={tr("qt.untilWhen")}>
                {times.map((t) => (
                  <option key={t || "frei"} value={t}>{t ? tr("qt.untilT", { time: t }) : tr("qt.noTime")}</option>
                ))}
              </select>
            </label>
          </div>

          <p className="qt-label">{tr("qt.areas")}</p>
          <div className="qt-row qt-areas" role="group" aria-label={tr("qt.areas")}>
            {[...quickAreas, ...areas.filter((a) => !quickAreas.includes(a))].map((a) => (
              <button key={a} type="button" onClick={() => toggleArea(a)} aria-pressed={areas.includes(a)} className={`qt-chip ${areas.includes(a) ? "is-on" : ""}`}>
                {areas.includes(a) && (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                )}
                {a}
              </button>
            ))}
            <span className="qt-add">
              <input
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCustom())}
                placeholder={tr("qt.ownArea")}
                aria-label={tr("qt.ownArea")}
                maxLength={40}
              />
              {custom.trim() && (
                <button type="button" onClick={addCustom} aria-label={tr("qt.addArea")}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                </button>
              )}
            </span>
          </div>

          {noteOpen || note ? (
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={tr("qt.notePh")}
              aria-label={tr("qt.note")}
              maxLength={300}
              rows={2}
              autoFocus={noteOpen && !note}
              className="qt-note"
            />
          ) : (
            <button type="button" onClick={() => setNoteOpen(true)} className="qt-notebtn">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
              {tr("qt.note")}
            </button>
          )}

          {forOther && (
            <button type="button" className="qt-proof" role="switch" aria-checked={proof} onClick={() => setProof(!proof)}><span>{tr("fin.askPhoto")}</span><i aria-hidden /></button>
          )}
          {summary && <p className="qt-sum">{summary}</p>}
          {error && <p className="mt-3 text-[14px] font-semibold text-danger">{error}</p>}
          <button type="button" onClick={create} disabled={!title.trim() || busy} className="qt-go">
            {busy ? tr("qt.creating") : forOther ? tr("qt.sendTo", { name: first(target!.name) }) : tr("qt.create")}
          </button>
        </div>
      )}
    </Sheet>
  );
}
