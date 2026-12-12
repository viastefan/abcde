"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Sheet from "./Sheet";
import { setActiveSite } from "@/lib/site-context";

/**
 * Globale Suche der App (Stefan, 12.12.2026, 12:00 Uhr): Öffnet
 * sich über die Such-Pille in der Sidebar (Muse-Muster) und
 * durchsucht Bereiche, Projekte, Team und Aufgaben. Tipp auf ein
 * Ergebnis navigiert direkt dorthin — keine tote Suche.
 */

type Target = { key: string; label: string; kind: "tab" | "section" };
type Site = { name: string; address?: string };
type Member = { name: string; email: string; memberRole?: string; avatarUrl?: string };
type Task = { id: string; title: string; siteName?: string };

const norm = (s: string) => s.toLowerCase().trim();

export default function AppSearchSheet({
  open,
  onClose,
  targets,
  isAdmin,
  onGoTab,
  onGoSection,
}: {
  open: boolean;
  onClose: () => void;
  targets: Target[];
  isAdmin: boolean;
  onGoTab: (key: string) => void;
  onGoSection: (key: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [sites, setSites] = useState<Site[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    const t = setTimeout(() => inputRef.current?.focus(), 380);
    void (async () => {
      const [cRes, tRes] = await Promise.all([
        fetch("/api/company", { cache: "no-store" }).catch(() => null),
        fetch("/api/tasks", { cache: "no-store" }).catch(() => null),
      ]);
      if (cRes?.ok) {
        const d = await cRes.json().catch(() => null);
        if (d) {
          setSites(Array.isArray(d.company?.sites) ? d.company.sites : []);
          setMembers(Array.isArray(d.members) ? d.members : []);
        }
      }
      if (tRes?.ok) {
        const d = await tRes.json().catch(() => null);
        if (d && Array.isArray(d.tasks)) setTasks(d.tasks);
      }
    })();
    return () => clearTimeout(t);
  }, [open ]);

  const q = norm(query);
  const hitTargets = useMemo(
    () => (q ? targets.filter((t) => norm(t.label).includes(q)) : targets),
    [targets, q],
  );
  const hitSites = useMemo(
    () => (q ? sites.filter((s) => norm(s.name).includes(q) || norm(s.address || "").includes(q)) : sites).slice(0, 6),
    [sites, q],
  );
  const hitMembers = useMemo(
    () => (q ? members.filter((m) => norm(m.name).includes(q) || norm(m.email).includes(q)).slice(0, 6) : []),
    [members, q],
  );
  const hitTasks = useMemo(
    () => (q ? tasks.filter((t) => norm(t.title).includes(q) || norm(t.siteName || "").includes(q)).slice(0, 6) : []),
    [tasks, q],
  );
  const nothing = q.length > 0 && hitTargets.length === 0 && hitSites.length === 0 && hitMembers.length === 0 && hitTasks.length === 0;

  const rowCls =
    "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-fill active:scale-[0.99]";
  const groupCls = "px-3 pb-1.5 pt-5 text-[12px] font-semibold text-faint first:pt-2";

  return (
    <Sheet open={open} onClose={onClose} label="Suche">
      <div className="px-1 pb-2">
        <div className="flex h-12 items-center gap-2.5 rounded-full bg-white px-4 shadow-sm ring-1 ring-line">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden className="shrink-0 text-soft">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.8-3.8" />
          </svg>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            type="search"
            enterKeyHint="search"
            placeholder="Bereiche, Projekte, Team, Aufgaben …"
            aria-label="Suche"
            className="min-w-0 flex-1 bg-transparent text-[16px] font-semibold text-ink outline-none placeholder:font-medium placeholder:text-faint [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Suche leeren"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-fill text-soft transition hover:text-ink active:scale-95"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden>
                <path d="M5 5l14 14M19 5L5 19" />
              </svg>
            </button>
          )}
        </div>

        <div className="max-h-[52dvh] overflow-y-auto pb-2">
          {hitTargets.length > 0 && (
            <>
              <p className={groupCls}>Bereiche</p>
              {hitTargets.map((t) => (
                <button
                  key={`${t.kind}-${t.key}`}
                  type="button"
                  className={rowCls}
                  onClick={() => {
                    if (t.kind === "tab") onGoTab(t.key);
                    else onGoSection(t.key);
                    onClose();
                  }}
                >
                  <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{t.label}</span>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-faint">
                    <path d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              ))}
            </>
          )}

          {hitSites.length > 0 && (
            <>
              <p className={groupCls}>Projekte</p>
              {hitSites.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  className={rowCls}
                  onClick={() => {
                    setActiveSite(s.name);
                    onGoTab("home");
                    onClose();
                  }}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{s.name}</span>
                    {s.address ? <span className="block truncate text-[13px] font-medium text-soft">{s.address}</span> : null}
                  </span>
                </button>
              ))}
            </>
          )}

          {hitMembers.length > 0 && (
            <>
              <p className={groupCls}>Team</p>
              {hitMembers.map((m) => (
                <button
                  key={m.email}
                  type="button"
                  className={rowCls}
                  onClick={() => {
                    onGoTab(isAdmin ? "admin" : "home");
                    onClose();
                  }}
                >
                  {m.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.avatarUrl} alt="" aria-hidden className="h-9 w-9 shrink-0 rounded-full object-cover" />
                  ) : (
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-field text-[13px] font-extrabold text-ink">
                      {(m.name || "?").trim().charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{m.name}</span>
                </button>
              ))}
            </>
          )}

          {hitTasks.length > 0 && (
            <>
              <p className={groupCls}>Aufgaben</p>
              {hitTasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={rowCls}
                  onClick={() => {
                    onGoSection("tasks");
                    onClose();
                  }}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{t.title}</span>
                    {t.siteName ? <span className="block truncate text-[13px] font-medium text-soft">{t.siteName}</span> : null}
                  </span>
                </button>
              ))}
            </>
          )}

          {nothing && (
            <p className="px-3 pb-2 pt-8 text-center text-[14px] font-medium text-soft">
              Nichts gefunden für „{query}“.
            </p>
          )}
        </div>
      </div>
    </Sheet>
  );
}
