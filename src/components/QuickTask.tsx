"use client";

import { useEffect, useMemo, useState } from "react";
import Sheet from "./Sheet";
import ObjectIcon from "./ObjectIcon";
import { suggestTaskIcon } from "@/lib/taskicons";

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

export default function QuickTaskHost() {
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState<{ siteName?: string; forEmail?: string }>({});
  useEffect(() => {
    const on = (e: Event) => {
      setPreset(((e as CustomEvent).detail as { siteName?: string; forEmail?: string }) || {});
      setOpen(true);
    };
    window.addEventListener(QUICK_TASK_EVENT, on);
    return () => window.removeEventListener(QUICK_TASK_EVENT, on);
  }, []);
  return <QuickTaskSheet open={open} onClose={() => setOpen(false)} presetSite={preset.siteName} presetEmail={preset.forEmail} />;
}

function QuickTaskSheet({ open, onClose, presetSite, presetEmail }: { open: boolean; onClose: () => void; presetSite?: string; presetEmail?: string }) {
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setSite(presetSite || "");
    setDay(0);
    setDue("");
    setAreas([]);
    setCustom("");
    setNote("");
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
      const myName = String(p?.me?.name || "Ich");
      setMe({ email: myEmail, name: myName });
      setIsLead(Boolean(c?.isOwner));
      const list: Member[] = (c?.members || []).filter((m: Member) => (m.memberRole || "worker") !== "client");
      if (c?.isOwner && myEmail && !list.some((m) => m.email.toLowerCase() === myEmail)) list.push({ name: myName, email: myEmail });
      setMembers(list);
      setSites(((c?.company?.sites || []) as { name: string }[]).map((s) => s.name));
      setForEmail(presetEmail && list.some((m) => m.email === presetEmail) ? presetEmail : c?.isOwner && list[0] ? list[0].email : myEmail);
    })();
  }, [open, presetSite, presetEmail]);

  const target = members.find((m) => m.email === forEmail);
  const forOther = isLead && target && target.email !== me?.email;
  const chosenAreas = areas.length ? areas : title.trim() ? [title.trim()] : [];
  const dayWord = day === 0 ? "heute" : day === 1 ? "morgen" : "übermorgen";
  const summary = useMemo(() => {
    if (!title.trim()) return "";
    const parts = [
      `„${title.trim()}"`,
      site ? `in ${site}` : "",
      `${dayWord}${due ? ` bis ${due} Uhr` : ""}`,
      forOther ? `für ${first(target!.name)}` : "",
    ].filter(Boolean);
    return `${parts.join(", ")}. ${chosenAreas.length} ${chosenAreas.length === 1 ? "Bereich" : "Bereiche"} zum Abhaken.`;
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
        areas: chosenAreas.map((label) => ({ label, icon: suggestTaskIcon(label) })),
      }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const d = res ? await res.json().catch(() => ({})) : {};
      setError(d.error || "Das hat nicht geklappt, bitte noch einmal.");
      return;
    }
    window.dispatchEvent(new Event("schifta:tasks-changed"));
    setDone(forOther ? `${first(target!.name)} hat die Aufgabe ${dayWord === "heute" ? "jetzt" : dayWord} in der App.` : "Die Aufgabe steht in deiner Liste.");
  }

  const times = ["", "09:00", "12:00", "15:00", "18:00"];

  return (
    <Sheet open={open} onClose={onClose} label="Neue Aufgabe">
      {done ? (
        <div className="qt-done">
          <span className="qt-check" aria-hidden>
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          </span>
          <h2 className="mt-4 text-[24px] font-extrabold">Aufgabe angelegt</h2>
          <p className="mt-1.5 text-[16px] font-semibold text-soft">{done}</p>
          <div className="mt-6 flex w-full flex-col gap-2">
            <button type="button" onClick={onClose} className="h-11 w-full rounded-full bg-ink text-[15px] font-bold text-paper">
              Fertig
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
              Noch eine anlegen
            </button>
          </div>
        </div>
      ) : (
        <div className="qt">
          <h2 className="text-[24px] font-extrabold">Neue Aufgabe</h2>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Was ist zu tun?"
            aria-label="Was ist zu tun?"
            maxLength={120}
            className="qt-title"
          />

          {sites.length > 0 && (
            <div className="qt-row" role="group" aria-label="Objekt">
              {sites.map((n) => (
                <button key={n} type="button" onClick={() => setSite(site === n ? "" : n)} className={`qt-chip ${site === n ? "is-on" : ""}`}>
                  <ObjectIcon name={n} size={18} bare />
                  {n}
                </button>
              ))}
            </div>
          )}

          {isLead && members.length > 0 && (
            <div className="qt-row" role="group" aria-label="Für wen?">
              {members.map((m) => (
                <button key={m.email} type="button" onClick={() => setForEmail(m.email)} className={`qt-chip ${forEmail === m.email ? "is-on" : ""}`}>
                  <span className="qt-av" aria-hidden>{first(m.name).slice(0, 1).toUpperCase()}</span>
                  {m.email === me?.email ? "Ich" : first(m.name)}
                </button>
              ))}
            </div>
          )}

          <div className="qt-row" role="group" aria-label="Wann?">
            {["Heute", "Morgen", "Übermorgen"].map((w, i) => (
              <button key={w} type="button" onClick={() => setDay(i)} className={`qt-chip ${day === i ? "is-on" : ""}`}>
                {w}
              </button>
            ))}
            <span className="qt-gap" aria-hidden />
            {times.map((t) => (
              <button key={t || "frei"} type="button" onClick={() => setDue(t)} className={`qt-chip ${due === t ? "is-on" : ""}`}>
                {t ? `bis ${t}` : "Ohne Uhrzeit"}
              </button>
            ))}
          </div>

          <div className="qt-row" role="group" aria-label="Bereiche">
            {[...QUICK_AREAS, ...areas.filter((a) => !QUICK_AREAS.includes(a))].map((a) => (
              <button key={a} type="button" onClick={() => toggleArea(a)} className={`qt-chip ${areas.includes(a) ? "is-on" : ""}`}>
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
                placeholder="Eigener Bereich"
                aria-label="Eigener Bereich"
                maxLength={40}
              />
              {custom.trim() && (
                <button type="button" onClick={addCustom} aria-label="Bereich hinzufügen">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                </button>
              )}
            </span>
          </div>

          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Hinweis für vor Ort (optional)"
            aria-label="Hinweis"
            maxLength={300}
            rows={2}
            className="qt-note"
          />

          {summary && <p className="qt-sum">{summary}</p>}
          {error && <p className="mt-3 text-[14px] font-semibold text-danger">{error}</p>}
          <button type="button" onClick={create} disabled={!title.trim() || busy} className="qt-go">
            {busy ? "Wird angelegt …" : forOther ? `An ${first(target!.name)} senden` : "Aufgabe anlegen"}
          </button>
        </div>
      )}
    </Sheet>
  );
}
