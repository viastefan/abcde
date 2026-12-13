"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Sheet from "./Sheet";
import Avatar from "./Avatar";
import ObjectIcon from "./ObjectIcon";
import { setActiveSite } from "@/lib/site-context";

/**
 * Globale Suche der App (neu 13.12.2026, Paket „ui"): ein Drag-Sheet
 * mit Griff. Durchsucht Bereiche und Menüpunkte, Einstellungen,
 * Personen, Objekte, Aufgaben und Schichten — jeder Treffer führt
 * wirklich zum Ziel:
 *  - Bereich/Menüpunkt → die Seite
 *  - Einstellung → das Einstellungs-Sheet mit offenem Panel
 *  - Person → das Gespräch mit ihr im Chat
 *  - Objekt → Home, auf dieses Objekt gefiltert
 *  - Aufgabe → ihre Detailseite
 *  - Schicht → Kalender
 * Suche ohne Umlaut-/Groß-Klein-Empfindlichkeit, mehrere Wörter müssen
 * alle passen; Pfeiltasten + Enter auf dem Desktop.
 */

export type SearchTarget = {
  key: string;
  label: string;
  kind: "tab" | "section" | "settings";
  /** 3D-Icon (Pfad unter /icons3d). */
  icon?: string;
  /** Zusätzliche Suchwörter (nicht sichtbar). */
  words?: string;
};
type Site = { name: string; address?: string };
type Member = { name: string; email: string; memberRole?: string; avatarUrl?: string };
type Task = { id: string; title: string; siteName?: string; date?: string };
type Entry = { id: string; title?: string; label?: string; date: string; startTime: string; endTime?: string };

type Hit = {
  id: string;
  group: string;
  title: string;
  sub?: string;
  icon: ReactNode;
  score: number;
  go: () => void;
};

/** Kleinbuchstaben, ohne Akzente, ß → ss. */
const fold = (s: string) =>
  (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss")
    .trim();

/** 0 = kein Treffer; höher = besser (Wortanfang vor Teilwort). */
function score(q: string[], hay: string, title: string): number {
  if (q.length === 0) return 1;
  const h = fold(hay);
  const t = fold(title);
  let sc = 0;
  for (const w of q) {
    if (!h.includes(w)) return 0;
    if (t.startsWith(w)) sc += 4;
    else if (t.includes(` ${w}`) || t.includes(`-${w}`)) sc += 3;
    else if (t.includes(w)) sc += 2;
    else sc += 1;
  }
  return sc;
}

function dayLabel(date: string): string {
  const d = new Date(`${date}T12:00:00`);
  const today = new Date();
  const tm = new Date(Date.now() + 86_400_000);
  if (d.toDateString() === today.toDateString()) return "Heute";
  if (d.toDateString() === tm.toDateString()) return "Morgen";
  return d.toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
}

function Img3d({ src }: { src: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" aria-hidden className="h-8 w-8 shrink-0 object-contain" />;
}

const GROUP_ORDER = ["Bereiche", "Einstellungen", "Personen", "Objekte", "Aufgaben", "Schichten"];

export default function AppSearchSheet({
  open,
  onClose,
  targets,
  myEmail,
  onGoTab,
  onGoSection,
  onGoSettings,
}: {
  open: boolean;
  onClose: () => void;
  targets: SearchTarget[];
  myEmail: string;
  onGoTab: (key: string) => void;
  onGoSection: (key: string) => void;
  onGoSettings: (panel: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [sites, setSites] = useState<Site[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(false);
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSel(0);
    // Fokus erst nach dem Hereinfahren (sonst springt iOS beim Öffnen).
    const t = setTimeout(() => inputRef.current?.focus(), 380);
    let alive = true;
    setLoading(true);
    void (async () => {
      const [cRes, tRes, sRes] = await Promise.all([
        fetch("/api/company", { cache: "no-store" }).catch(() => null),
        fetch("/api/tasks", { cache: "no-store" }).catch(() => null),
        fetch("/api/schedule", { cache: "no-store" }).catch(() => null),
      ]);
      const c = cRes?.ok ? await cRes.json().catch(() => null) : null;
      const tk = tRes?.ok ? await tRes.json().catch(() => null) : null;
      const sc = sRes?.ok ? await sRes.json().catch(() => null) : null;
      if (!alive) return;
      setSites(Array.isArray(c?.company?.sites) ? c.company.sites : []);
      setMembers(Array.isArray(c?.members) ? c.members : []);
      setTasks(Array.isArray(tk?.tasks) ? tk.tasks : []);
      setEntries(Array.isArray(sc?.entries) ? sc.entries : []);
      setLoading(false);
    })();
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [open]);

  const words = useMemo(() => fold(query).split(/\s+/).filter(Boolean), [query]);

  const hits = useMemo<Hit[]>(() => {
    const out: Hit[] = [];
    const done = (fn: () => void) => () => {
      onClose();
      fn();
    };
    for (const t of targets) {
      const sc = score(words, `${t.label} ${t.words || ""}`, t.label);
      if (!sc) continue;
      out.push({
        id: `${t.kind}-${t.key}`,
        group: t.kind === "settings" ? "Einstellungen" : "Bereiche",
        title: t.label,
        icon: <Img3d src={t.icon || "/icons3d/einstellungen.png"} />,
        score: sc,
        go: done(() => {
          if (t.kind === "tab") onGoTab(t.key);
          else if (t.kind === "section") onGoSection(t.key);
          else onGoSettings(t.key);
        }),
      });
    }
    if (words.length === 0) return out.filter((h) => h.group === "Bereiche");

    const me = fold(myEmail);
    for (const m of members) {
      if (fold(m.email) === me) continue;
      const sc = score(words, `${m.name} ${m.email}`, m.name);
      if (!sc) continue;
      out.push({
        id: `p-${m.email}`,
        group: "Personen",
        title: m.name || m.email,
        icon: <Avatar name={m.name} email={m.email} avatarUrl={m.avatarUrl} size={32} />,
        score: sc,
        go: done(() => {
          try {
            sessionStorage.setItem("schifta:open-chat-with", m.email);
          } catch {
            /* egal */
          }
          onGoTab("chat");
          window.setTimeout(() => window.dispatchEvent(new Event("schifta:open-chat-with")), 60);
        }),
      });
    }
    for (const s of sites) {
      const sc = score(words, `${s.name} ${s.address || ""}`, s.name);
      if (!sc) continue;
      out.push({
        id: `o-${s.name}`,
        group: "Objekte",
        title: s.name,
        sub: s.address || undefined,
        icon: <ObjectIcon name={s.name} size={32} />,
        score: sc,
        go: done(() => {
          setActiveSite(s.name);
          onGoTab("home");
        }),
      });
    }
    for (const t of tasks) {
      const sc = score(words, `${t.title} ${t.siteName || ""}`, t.title);
      if (!sc) continue;
      out.push({
        id: `t-${t.id}`,
        group: "Aufgaben",
        title: t.title,
        sub: t.siteName && t.siteName !== t.title ? t.siteName : undefined,
        icon: <ObjectIcon name={t.siteName || t.title} size={32} />,
        score: sc,
        go: done(() => {
          try {
            sessionStorage.setItem("schifta:open-task", t.id);
          } catch {
            /* egal */
          }
          onGoTab("home");
          window.setTimeout(() => window.dispatchEvent(new Event("schifta:open-task")), 60);
        }),
      });
    }
    for (const e of entries) {
      const name = e.label || e.title || "Schicht";
      const when = `${dayLabel(e.date)}, ${e.startTime}${e.endTime ? `–${e.endTime}` : ""} Uhr`;
      const sc = score(words, `${name} ${e.title || ""} ${when} ${e.date}`, name);
      if (!sc) continue;
      out.push({
        id: `s-${e.id}`,
        group: "Schichten",
        title: name,
        sub: when,
        icon: <ObjectIcon name={name} size={32} />,
        score: sc,
        go: done(() => onGoTab("schedule")),
      });
    }
    // Je Gruppe nach Güte, höchstens 6 Treffer.
    const grouped: Hit[] = [];
    for (const g of GROUP_ORDER) {
      grouped.push(...out.filter((h) => h.group === g).sort((a, b) => b.score - a.score).slice(0, 6));
    }
    return grouped;
  }, [targets, words, members, sites, tasks, entries, myEmail, onClose, onGoTab, onGoSection, onGoSettings]);

  useEffect(() => setSel(0), [query]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-hit="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((i) => Math.min(hits.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      hits[sel]?.go();
    }
  }

  const nothing = words.length > 0 && hits.length === 0;

  return (
    <Sheet open={open} onClose={onClose} label="Suche" size="lg">
      <div className="pb-2">
        <h2 className="text-[22px] font-bold tracking-tight">Suche</h2>
        <div className="sheet-tile mt-4 flex h-[52px] items-center gap-3 rounded-[18px] px-4">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden className="shrink-0 text-soft">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.8-3.8" />
          </svg>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKey}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Personen, Objekte, Aufgaben …"
            aria-label="Suche"
            aria-controls="app-search-results"
            className="min-w-0 flex-1 bg-transparent text-[17px] font-semibold text-ink outline-none placeholder:font-semibold placeholder:text-faint [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Suche leeren"
              className="sheet-x grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink transition active:scale-90"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          )}
        </div>

        <div ref={listRef} id="app-search-results" role="listbox" aria-label="Treffer" className="mt-2">
          {hits.map((h, i) => {
            const head = i === 0 || hits[i - 1].group !== h.group;
            return (
              <div key={h.id}>
                {head && <p className="px-2 pb-1.5 pt-5 text-[15px] font-bold text-soft">{h.group}</p>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === sel}
                  data-hit={i}
                  onClick={h.go}
                  onMouseMove={() => setSel(i)}
                  className={`search-row flex w-full items-center gap-3.5 rounded-[18px] px-2.5 py-2.5 text-left transition active:scale-[0.99] ${
                    i === sel && words.length > 0 ? "is-sel" : ""
                  }`}
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center">{h.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-bold tracking-tight">{h.title}</span>
                    {h.sub && <span className="block truncate text-[14px] font-semibold text-soft">{h.sub}</span>}
                  </span>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-soft opacity-60">
                    <path d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </div>
            );
          })}

          {nothing && (
            <div className="px-2 pb-4 pt-10 text-center">
              <p className="text-[17px] font-bold tracking-tight">
                {loading ? "Sucht …" : <>Nichts gefunden für „{query.trim()}“</>}
              </p>
              {!loading && (
                <p className="mx-auto mt-2 max-w-xs text-[15px] font-semibold leading-snug text-soft">
                  Gesucht wird in Personen, Objekten, Aufgaben, Schichten und Einstellungen.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </Sheet>
  );
}
